import crypto from 'crypto';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { type AuthenticatedRequest, requireSupabaseAuth } from './auth.ts';
import {
  getSupabaseAdminClient,
  getSupabaseAnonClient,
  getSupabaseClientWithToken,
  isSupabaseConfigured,
} from '../lib/supabase.ts';
import type { CookieConsentPreferences } from '../../shared/types.ts';

const CONSENT_COOKIE_NAME = 'va_cookie_consent';
const POLICY_VERSION = '2026.1-FR';
const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

const consentSchema = z.object({
  analytics: z.boolean(),
  personalization: z.boolean(),
  communication: z.boolean(),
});

const gdprRequestSchema = z.object({
  email: z.string().email(),
  rightType: z.enum(['access', 'rectification', 'erasure', 'portability', 'restriction', 'objection']),
  details: z.string().max(2000).optional().default(''),
});

const RIGHT_LABELS: Record<z.infer<typeof gdprRequestSchema>['rightType'], string> = {
  access: 'Droit d’accès (Art. 15 RGPD)',
  rectification: 'Droit de rectification (Art. 16 RGPD)',
  erasure: 'Droit à l’effacement / oubli (Art. 17 RGPD)',
  portability: 'Droit à la portabilité (Art. 20 RGPD)',
  restriction: 'Droit à la limitation du traitement (Art. 18 RGPD)',
  objection: 'Droit d’opposition (Art. 21 RGPD)',
};

function extractOptionalToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.va_sb_token;
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return null;
}

function parseConsentCookie(req: Request): CookieConsentPreferences | null {
  const raw = req.cookies?.[CONSENT_COOKIE_NAME];
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CookieConsentPreferences>;
    if (typeof parsed.analytics !== 'boolean' || typeof parsed.consentId !== 'string') {
      return null;
    }
    return {
      necessary: true,
      analytics: parsed.analytics,
      personalization: Boolean(parsed.personalization),
      communication: Boolean(parsed.communication),
      version: parsed.version || POLICY_VERSION,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      consentId: parsed.consentId,
    };
  } catch {
    return null;
  }
}

export function createPrivacyRouter(): Router {
  const router = Router();

  router.get('/locale/detect', (req, res) => {
    const acceptLanguage = String(req.headers['accept-language'] ?? 'fr-FR');
    const primaryTag = acceptLanguage.split(',')[0]?.trim() ?? 'fr-FR';
    const [langRaw, regionRaw] = primaryTag.split(/[-_]/);
    const langLower = (langRaw ?? 'fr').toLowerCase();
    const regionUpper = (regionRaw ?? '').toUpperCase();

    const language = ['fr', 'en', 'es', 'de'].includes(langLower) ? langLower : 'en';
    const regionCurrencyMap: Record<string, string> = {
      US: 'USD',
      GB: 'GBP',
      UK: 'GBP',
      CH: 'CHF',
      CA: 'CAD',
      BJ: 'XOF',
      SN: 'XOF',
      CI: 'XOF',
      TG: 'XOF',
      ML: 'XOF',
      BF: 'XOF',
      NE: 'XOF',
    };
    const currency = regionCurrencyMap[regionUpper] ?? (langLower === 'en' && !regionUpper ? 'USD' : 'EUR');
    res.json({
      detectedLanguage: language,
      detectedCurrency: currency,
      acceptLanguage,
    });
  });

  // Read cookie consent state (+ Supabase consent history if signed in)
  router.get('/privacy/consent', async (req, res) => {
    const cookieConsent = parseConsentCookie(req);
    let history: Array<{
      id: string;
      consent_type: string;
      accepted: boolean;
      policy_version: string;
      recorded_at: string;
    }> = [];

    const token = extractOptionalToken(req);
    if (token && isSupabaseConfigured()) {
      try {
        const anon = getSupabaseAnonClient();
        const { data: userData } = anon ? await anon.auth.getUser(token) : { data: { user: null } };
        if (userData?.user) {
          const client = getSupabaseAdminClient() ?? getSupabaseClientWithToken(token);
          if (client) {
            const { data: rows } = await client
              .from('consents')
              .select('id, consent_type, accepted, policy_version, recorded_at')
              .eq('user_id', userData.user.id)
              .order('recorded_at', { ascending: false })
              .limit(12);
            if (Array.isArray(rows)) {
              history = rows;
            }
          }
        }
      } catch {
        // Non-blocking audit lookup
      }
    }

    res.json({
      policyVersion: POLICY_VERSION,
      retentionDays: 180,
      consent: cookieConsent,
      history,
    });
  });

  // Persist CNIL-compliant consent preferences in cookie + Supabase audit trail when signed in
  router.post('/privacy/consent', async (req, res) => {
    const parsed = consentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Préférences de consentement invalides.' });
      return;
    }

    const consent: CookieConsentPreferences = {
      necessary: true,
      analytics: parsed.data.analytics,
      personalization: parsed.data.personalization,
      communication: parsed.data.communication,
      version: POLICY_VERSION,
      updatedAt: new Date().toISOString(),
      consentId: `CNS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    };

    res.cookie(CONSENT_COOKIE_NAME, JSON.stringify(consent), {
      httpOnly: false,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      maxAge: SIX_MONTHS_MS,
      path: '/',
    });

    let persistedToSupabase = false;
    const token = extractOptionalToken(req);
    if (token && isSupabaseConfigured()) {
      try {
        const anon = getSupabaseAnonClient();
        const { data: userData } = anon ? await anon.auth.getUser(token) : { data: { user: null } };
        if (userData?.user) {
          const adminClient = getSupabaseAdminClient();
          if (adminClient) {
            const clientIp =
              (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
              req.ip ||
              '';
            const maskedIp = clientIp ? crypto.createHash('sha256').update(clientIp).digest('hex').slice(0, 16) : null;

            await adminClient.from('consents').insert([
              {
                user_id: userData.user.id,
                consent_type: 'cookies_analytics',
                accepted: consent.analytics,
                policy_version: POLICY_VERSION,
                ip_address: maskedIp,
              },
              {
                user_id: userData.user.id,
                consent_type: 'cookies_personalization',
                accepted: consent.personalization,
                policy_version: POLICY_VERSION,
                ip_address: maskedIp,
              },
              {
                user_id: userData.user.id,
                consent_type: 'cookies_communication',
                accepted: consent.communication,
                policy_version: POLICY_VERSION,
                ip_address: maskedIp,
              },
            ]);
            persistedToSupabase = true;
          }
        }
      } catch {
        // Cookie remains authoritative if user session check fails
      }
    }

    res.status(200).json({ consent, persistedToSupabase });
  });

  // GDPR Article 20 — Portable data export (authenticated user's own records via Supabase)
  router.get('/privacy/export', requireSupabaseAuth, async (req: AuthenticatedRequest, res) => {
    const client = getSupabaseAdminClient() ?? getSupabaseClientWithToken(req.user!.accessToken);
    if (!client) {
      res.status(503).json({ error: 'Client Supabase indisponible.' });
      return;
    }

    const userId = req.user!.id;
    const [profileRes, addressesRes, configsRes, ordersRes, plansRes, paymentsRes, consentsRes, ticketsRes] =
      await Promise.all([
        client.from('user_profiles').select('*').eq('id', userId).maybeSingle(),
        client.from('user_addresses').select('*').eq('user_id', userId),
        client.from('vehicle_configurations').select('*').eq('user_id', userId),
        client.from('orders').select('*').eq('user_id', userId),
        client.from('acquisition_plans').select('*').eq('user_id', userId),
        client.from('payments').select('*').eq('user_id', userId),
        client.from('consents').select('*').eq('user_id', userId).order('recorded_at', { ascending: false }),
        client.from('support_tickets').select('*').eq('user_id', userId),
      ]);

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      policyVersion: POLICY_VERSION,
      dataController: 'VoltAxis Mobility & Capital (France)',
      subject: {
        id: userId,
        email: req.user!.email,
        profile: profileRes.data ?? null,
        addresses: addressesRes.data ?? [],
      },
      consents: consentsRes.data ?? [],
      commerce: {
        configurations: configsRes.data ?? [],
        orders: ordersRes.data ?? [],
        acquisitionPlans: plansRes.data ?? [],
        payments: paymentsRes.data ?? [],
      },
      supportTickets: ticketsRes.data ?? [],
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="voltaxis-export-rgpd.json"');
    res.status(200).send(JSON.stringify(exportPayload, null, 2));
  });

  // GDPR Articles 15-21 — Submit formal privacy right request (persisted in Supabase CRM)
  router.post('/privacy/requests', async (req: AuthenticatedRequest, res) => {
    const parsed = gdprRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Veuillez renseigner une adresse e-mail valide et le droit exercé.' });
      return;
    }

    const adminClient = getSupabaseAdminClient();
    if (!adminClient) {
      res.status(503).json({
        error: 'Connectez Supabase dans Settings > Secrets pour enregistrer les requêtes RGPD en base.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
      return;
    }

    let userId: string | null = null;
    const token = extractOptionalToken(req);
    if (token) {
      const anon = getSupabaseAnonClient();
      const { data } = anon ? await anon.auth.getUser(token) : { data: { user: null } };
      userId = data.user?.id ?? null;
    }

    const ref = `RGPD-FR-${crypto.randomInt(100000, 999999)}`;
    const rightLabel = RIGHT_LABELS[parsed.data.rightType];
    const messageBody = [
      `Demande RGPD : ${rightLabel}`,
      `Demandeur : ${parsed.data.email}`,
      parsed.data.details ? `Précisions : ${parsed.data.details}` : 'Aucune précision complémentaire.',
      'Délai réglementaire de réponse : 30 jours maximum (Art. 12.3 RGPD).',
    ].join('\n');

    const { data: ticket, error } = await adminClient
      .from('support_tickets')
      .insert({
        ticket_number: ref,
        user_id: userId,
        email: parsed.data.email,
        channel: 'web_form',
        subject: `[RGPD] ${rightLabel}`,
        message: messageBody,
        priority: 'high',
        status: 'open',
      })
      .select()
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    if (userId) {
      await adminClient.from('audit_logs').insert({
        actor_id: userId,
        actor_role: 'customer',
        action: `gdpr_request_${parsed.data.rightType}`,
        target_table: 'support_tickets',
        target_id: ticket.id,
        details: { reference: ref, rightType: parsed.data.rightType },
      });
    }

    res.status(201).json({
      reference: ref,
      rightLabel,
      ticket,
    });
  });

  return router;
}
