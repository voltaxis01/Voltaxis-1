import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  getSupabaseAdminClient,
  getSupabaseAnonClient,
  getSupabaseClientWithToken,
  isSupabaseConfigured,
} from '../lib/supabase.ts';
import type { RbacRoleCode } from '../../shared/types.ts';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    roles: RbacRoleCode[];
    accessToken: string;
  };
}

const COOKIE_NAME = 'va_sb_token';

function extractAccessToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.[COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return null;
}

function setSessionCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function verifySameOriginForCookieMutation(req: Request): boolean {
  if (req.headers.authorization?.startsWith('Bearer ')) return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function requireSupabaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!isSupabaseConfigured()) {
    res.status(503).json({
      error: 'Supabase n’est pas encore configuré dans les secrets d’environnement (SUPABASE_URL / SUPABASE_ANON_KEY).',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !verifySameOriginForCookieMutation(req)) {
    res.status(403).json({ error: 'Origine de requête non autorisée.' });
    return;
  }

  const token = extractAccessToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentification requise via Supabase.' });
    return;
  }

  const supabase = getSupabaseAnonClient();
  if (!supabase) {
    res.status(503).json({ error: 'Client Supabase indisponible.', code: 'SUPABASE_NOT_CONFIGURED' });
    return;
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    res.status(401).json({ error: 'Session Supabase invalide ou expirée.' });
    return;
  }

  let roles: RbacRoleCode[] = [];
  const adminOrUserClient = getSupabaseAdminClient() ?? getSupabaseClientWithToken(token);
  if (adminOrUserClient) {
    const { data: roleRows } = await adminOrUserClient
      .from('user_roles')
      .select('role_code')
      .eq('user_id', data.user.id);
    if (Array.isArray(roleRows)) {
      roles = roleRows.map((r) => r.role_code as RbacRoleCode);
    }
  }

  req.user = {
    id: data.user.id,
    email: data.user.email ?? '',
    roles,
    accessToken: token,
  };
  next();
}

export function requireRbacRole(allowedRoles: RbacRoleCode[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const userRoles = req.user?.roles ?? [];
    const authorized =
      userRoles.includes('super_admin') ||
      userRoles.some((r) => allowedRoles.includes(r));

    if (!authorized) {
      res.status(403).json({
        error: 'Accès refusé : privilèges RBAC insuffisants pour cette opération.',
        requiredRoles: allowedRoles,
      });
      return;
    }
    next();
  };
}

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(100),
  residenceCountry: z.enum(['FR', 'US', 'BJ']).default('FR'),
  acceptedTerms: z.literal(true),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

export function createAuthRouter(): Router {
  const router = Router();

  router.get('/status', (_req, res) => {
    res.json({
      provider: 'supabase',
      configured: isSupabaseConfigured(),
      mfaSupported: true,
    });
  });

  router.post('/register', async (req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({
        error: 'Configuration Supabase requise dans Settings > Secrets (SUPABASE_URL, SUPABASE_ANON_KEY).',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
      return;
    }

    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données d’inscription invalides.', details: parsed.error.flatten() });
      return;
    }

    const supabase = getSupabaseAnonClient()!;
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: {
          full_name: parsed.data.fullName,
          residence_country: parsed.data.residenceCountry,
        },
      },
    });

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    const adminClient = getSupabaseAdminClient();
    if (adminClient && data.user) {
      await adminClient.from('user_profiles').upsert({
        id: data.user.id,
        email: parsed.data.email,
        full_name: parsed.data.fullName,
        residence_country: parsed.data.residenceCountry,
        preferred_language: 'fr',
        preferred_currency: 'EUR',
      });
      await adminClient.from('consents').insert({
        user_id: data.user.id,
        consent_type: 'terms_and_rgpd',
        accepted: true,
        policy_version: '2026.1-FR',
      });
    }

    if (data.session?.access_token) {
      setSessionCookie(res, data.session.access_token);
    }

    res.status(201).json({
      user: data.user ? { id: data.user.id, email: data.user.email } : null,
      requiresEmailVerification: !data.session,
      accessToken: data.session?.access_token ?? null,
    });
  });

  router.post('/login', async (req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({
        error: 'Configuration Supabase requise dans Settings > Secrets (SUPABASE_URL, SUPABASE_ANON_KEY).',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
      return;
    }

    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Identifiants invalides.' });
      return;
    }

    const supabase = getSupabaseAnonClient()!;
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error || !data.session || !data.user) {
      res.status(401).json({ error: error?.message || 'Échec de connexion Supabase.' });
      return;
    }

    setSessionCookie(res, data.session.access_token);
    res.json({
      user: {
        id: data.user.id,
        email: data.user.email,
      },
      accessToken: data.session.access_token,
    });
  });

  router.get('/me', requireSupabaseAuth, async (req: AuthenticatedRequest, res) => {
    const client = getSupabaseAdminClient() ?? getSupabaseClientWithToken(req.user!.accessToken);
    let profile = null;
    if (client) {
      const { data } = await client
        .from('user_profiles')
        .select('*')
        .eq('id', req.user!.id)
        .maybeSingle();
      profile = data;
    }

    res.json({
      user: {
        id: req.user!.id,
        email: req.user!.email,
        roles: req.user!.roles,
        profile,
      },
    });
  });

  router.post('/mfa/enroll', requireSupabaseAuth, async (req: AuthenticatedRequest, res) => {
    const client = getSupabaseClientWithToken(req.user!.accessToken);
    if (!client) {
      res.status(503).json({ error: 'Supabase non configuré.' });
      return;
    }
    const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp' });
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json({ factorId: data.id, totp: data.totp });
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      path: '/',
    });
    res.json({ ok: true });
  });

  return router;
}
