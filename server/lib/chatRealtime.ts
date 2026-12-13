import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { getSupabaseAdminClient, getSupabaseAnonClient, isSupabaseConfigured } from './supabase.ts';
import type { RbacRoleCode } from '../../shared/types.ts';

interface ClientSubscription {
  ws: WebSocket;
  sessionId?: string;
  isAdmin: boolean;
  adminEmail?: string;
}

const clients = new Set<ClientSubscription>();

const CHAT_ADMIN_ROLES: RbacRoleCode[] = ['super_admin', 'admin', 'tech_admin', 'support_manager'];

async function verifyAdminAccessToken(token: string): Promise<{ ok: boolean; email?: string }> {
  if (!token || !isSupabaseConfigured()) return { ok: false };
  try {
    const anon = getSupabaseAnonClient();
    const admin = getSupabaseAdminClient();
    if (!anon || !admin) return { ok: false };

    const { data, error } = await anon.auth.getUser(token);
    if (error || !data.user) return { ok: false };

    const { data: roleRows } = await admin
      .from('user_roles')
      .select('role_code')
      .eq('user_id', data.user.id);

    const roles = (roleRows ?? []).map((r) => r.role_code as RbacRoleCode);
    const allowed = roles.some((r) => CHAT_ADMIN_ROLES.includes(r));
    return allowed ? { ok: true, email: data.user.email ?? undefined } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export function attachChatWebSocketServer(httpServer: HttpServer): void {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/chat' });

  wss.on('connection', (ws: WebSocket) => {
    const sub: ClientSubscription = { ws, isAdmin: false };
    clients.add(sub);

    ws.on('message', async (raw: any) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          sessionId?: string;
          role?: 'visitor' | 'admin';
          accessToken?: string;
        };

        if (msg.type === 'subscribe') {
          if (typeof msg.sessionId === 'string' && msg.sessionId.trim()) {
            sub.sessionId = msg.sessionId.trim();
          }
          if (msg.role === 'admin' && typeof msg.accessToken === 'string') {
            const verified = await verifyAdminAccessToken(msg.accessToken);
            sub.isAdmin = verified.ok;
            sub.adminEmail = verified.email;
            ws.send(
              JSON.stringify({
                type: 'subscribed',
                role: verified.ok ? 'admin' : 'visitor',
                sessionId: sub.sessionId ?? null,
              }),
            );
            return;
          }
          ws.send(
            JSON.stringify({
              type: 'subscribed',
              role: 'visitor',
              sessionId: sub.sessionId ?? null,
            }),
          );
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        // Ignore malformed WS payloads cleanly
      }
    });

    ws.on('close', () => {
      clients.delete(sub);
    });

    ws.on('error', () => {
      clients.delete(sub);
    });
  });
}

export function broadcastChatEvent(sessionId: string, event: Record<string, unknown>): void {
  const payload = JSON.stringify({ ...event, sessionId });
  for (const c of clients) {
    if (c.ws.readyState !== WebSocket.OPEN) continue;
    if (c.isAdmin || c.sessionId === sessionId) {
      c.ws.send(payload);
    }
  }
}

export function broadcastAdminAlert(event: Record<string, unknown>): void {
  const payload = JSON.stringify(event);
  for (const c of clients) {
    if (c.ws.readyState !== WebSocket.OPEN) continue;
    if (c.isAdmin) {
      c.ws.send(payload);
    }
  }
}
