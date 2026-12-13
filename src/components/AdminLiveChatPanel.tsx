import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BellRing, Bot, Headset, RefreshCw, Send } from 'lucide-react';
import type {
  AdminNotificationRecord,
  ChatMessageRecord,
  ChatSessionRecord,
} from '../../shared/types';
import { usePlatform } from '../context/PlatformContext';

interface AdminLiveChatPanelProps {
  accessToken: string | null;
}

function formatSessionStatusLabel(status: ChatSessionRecord['status']): string {
  switch (status) {
    case 'blocked':
      return 'Chat bloqué · Alerte';
    case 'escalated':
      return 'Relais demandé';
    case 'human_takeover':
      return 'Conseiller en direct';
    case 'resolved':
      return 'Résolu';
    default:
      return 'Conciergerie active';
  }
}

export function AdminLiveChatPanel({ accessToken }: AdminLiveChatPanelProps) {
  const { showToast } = usePlatform();
  const [sessions, setSessions] = useState<ChatSessionRecord[]>([]);
  const [notifications, setNotifications] = useState<AdminNotificationRecord[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingInbox, setLoadingInbox] = useState(true);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (accessToken) h.Authorization = `Bearer ${accessToken}`;
    return h;
  }, [accessToken]);

  const loadInbox = useCallback(async () => {
    setLoadingInbox(true);
    try {
      const res = await fetch('/api/v1/admin/chat/sessions', { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      const loadedSessions = (data.sessions ?? []) as ChatSessionRecord[];
      setSessions(loadedSessions);
      setNotifications((data.notifications ?? []) as AdminNotificationRecord[]);
      if (!selectedSessionId && loadedSessions.length > 0) {
        setSelectedSessionId(loadedSessions[0].id);
      }
    } finally {
      setLoadingInbox(false);
    }
  }, [authHeaders, selectedSessionId]);

  const loadThread = useCallback(
    async (sessionId: string) => {
      const res = await fetch(`/api/v1/admin/chat/sessions/${sessionId}`, {
        headers: authHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json();
      setMessages((data.messages ?? []) as ChatMessageRecord[]);
      if (data.session) {
        setSessions((prev) =>
          prev.map((s) => (s.id === data.session.id ? (data.session as ChatSessionRecord) : s)),
        );
      }
    },
    [authHeaders],
  );

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  useEffect(() => {
    if (selectedSessionId) {
      void loadThread(selectedSessionId);
    }
  }, [selectedSessionId, loadThread]);

  // Real-time WebSocket stream for Admin & Super Admin
  useEffect(() => {
    if (!accessToken) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/chat`;
    let ws: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const connect = () => {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        ws?.send(
          JSON.stringify({
            type: 'subscribe',
            role: 'admin',
            accessToken,
          }),
        );
      };
      ws.onmessage = (evt) => {
        try {
          const payload = JSON.parse(String(evt.data)) as {
            type?: string;
            sessionId?: string;
            session?: ChatSessionRecord;
            message?: ChatMessageRecord;
            notification?: AdminNotificationRecord;
          };

          if (payload.type === 'notification:new' && payload.notification) {
            setNotifications((prev) => {
              if (prev.some((n) => n.id === payload.notification!.id)) return prev;
              return [payload.notification!, ...prev];
            });
            showToast(payload.notification.title);
          }

          if (payload.session) {
            setSessions((prev) => {
              const exists = prev.some((s) => s.id === payload.session!.id);
              const updated = exists
                ? prev.map((s) => (s.id === payload.session!.id ? payload.session! : s))
                : [payload.session!, ...prev];
              return [...updated].sort(
                (a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime(),
              );
            });
          }

          if (payload.message && payload.sessionId === selectedSessionId) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === payload.message!.id)) return prev;
              return [...prev, payload.message!];
            });
          } else if (payload.type === 'session:new' && !selectedSessionId && payload.session) {
            setSelectedSessionId(payload.session.id);
          }
        } catch {
          // ignore malformed frames
        }
      };
      ws.onclose = () => {
        if (!closed) {
          timer = setTimeout(connect, 3000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      ws?.close();
    };
  }, [accessToken, selectedSessionId, showToast]);

  const selectedSession = sessions.find((s) => s.id === selectedSessionId) ?? null;
  const unreadNotifs = notifications.filter((n) => !n.is_read);

  async function handleTakeover(sessionId: string) {
    const res = await fetch(`/api/v1/admin/chat/sessions/${sessionId}/takeover`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Impossible de prendre le relais.');
      return;
    }
    setSelectedSessionId(sessionId);
    showToast('Vous avez pris le relais humain sur cette conversation.');
    await loadInbox();
    await loadThread(sessionId);
  }

  async function handleHandback(sessionId: string) {
    const res = await fetch(`/api/v1/admin/chat/sessions/${sessionId}/handback`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Impossible de retourner le relais à la conciergerie.');
      return;
    }
    showToast('Relais retourné à la Conciergerie interne VoltAxis.');
    await loadInbox();
    await loadThread(sessionId);
  }

  async function handleSendReply(e: FormEvent) {
    e.preventDefault();
    if (!selectedSessionId || !replyText.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/v1/admin/chat/sessions/${selectedSessionId}/reply`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ content: replyText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Erreur lors de l’envoi.');
        return;
      }
      setReplyText('');
      if (data.message) {
        setMessages((prev) => (prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]));
      }
      await loadInbox();
    } finally {
      setSending(false);
    }
  }

  async function handleMarkNotificationRead(id: string) {
    await fetch(`/api/v1/admin/chat/notifications/${id}/read`, {
      method: 'POST',
      headers: authHeaders(),
    });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  }

  return (
    <section className="border border-black/15 rounded-lg overflow-hidden bg-white">
      <div className="bg-[#111111] text-white px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold">
            Discussions Chat IA, Alertes &amp; Relais Humain en Direct
          </h2>
          <p className="text-xs text-white/75 mt-0.5">
            Suivez les conversations visiteurs en temps réel, prenez le relais en un clic si le chat est bloqué, puis
            retournez la main à l’IA.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadInbox()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 rounded-md self-start whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingInbox ? 'animate-spin' : ''}`} />
          <span>Actualiser ({sessions.length})</span>
        </button>
      </div>

      {/* Real-time Admin Notifications for blocked/escalated chats */}
      {unreadNotifs.length > 0 && (
        <div className="bg-[#FFF5F5] border-b border-[#E82127]/25 px-6 py-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#DC2626]">
            <BellRing className="w-4 h-4 shrink-0" />
            <span>{unreadNotifs.length} alerte(s) chat nécessitant votre attention</span>
          </div>
          <div className="space-y-2">
            {unreadNotifs.slice(0, 4).map((n) => (
              <div
                key={n.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-black/10 rounded-md px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#111111]">{n.title}</p>
                  <p className="text-[#8A8A8A] truncate">{n.body}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {n.session_id && (
                    <button
                      type="button"
                      onClick={() => void handleTakeover(n.session_id!)}
                      className="px-3 py-1.5 bg-[#E82127] text-white font-semibold rounded hover:bg-[#c81b20] whitespace-nowrap"
                    >
                      Prendre le relais
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleMarkNotificationRead(n.id)}
                    className="px-2.5 py-1.5 border border-black/15 rounded hover:border-black whitespace-nowrap"
                  >
                    Marquer lu
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Split View: Sessions List + Active Thread */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
        {/* Left: Sessions */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-black/10 divide-y divide-black/10 max-h-[480px] overflow-y-auto">
          {sessions.length === 0 ? (
            <p className="p-6 text-xs text-[#8A8A8A]">Aucune conversation chat enregistrée pour le moment.</p>
          ) : (
            sessions.map((s) => {
              const active = s.id === selectedSessionId;
              const urgent = s.status === 'blocked' || s.status === 'escalated';
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSessionId(s.id)}
                  className={`w-full text-left p-4 space-y-1 transition-colors ${
                    active ? 'bg-[#F4F4F4]' : 'bg-white hover:bg-[#FAFAFA]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#111111] truncate">{s.visitor_name}</span>
                    <span
                      className={`font-mono text-[11px] shrink-0 ${
                        urgent
                          ? 'text-[#DC2626] font-bold'
                          : s.handler_mode === 'human'
                            ? 'text-[#16A34A] font-semibold'
                            : 'text-[#8A8A8A]'
                      }`}
                    >
                      {formatSessionStatusLabel(s.status)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#8A8A8A] truncate">
                    {s.visitor_email || s.current_page} · Langue : {s.detected_language.toUpperCase()}
                  </p>
                  <p className="text-xs text-[#111111]/80 truncate">{s.last_message_preview}</p>
                </button>
              );
            })
          )}
        </div>

        {/* Right: Active Conversation + Takeover / Handback */}
        <div className="lg:col-span-8 flex flex-col max-h-[480px]">
          {!selectedSession ? (
            <div className="flex-1 flex items-center justify-center p-8 text-xs text-[#8A8A8A]">
              Sélectionnez une discussion à gauche pour suivre les messages ou prendre le relais.
            </div>
          ) : (
            <>
              <div className="px-5 py-3 border-b border-black/10 bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#111111]">
                    {selectedSession.visitor_name}{' '}
                    {selectedSession.visitor_email ? `(${selectedSession.visitor_email})` : ''}
                  </p>
                  <p className="text-[11px] text-[#8A8A8A]">
                    Mode :{' '}
                    <span className="font-semibold text-[#111111]">
                      {selectedSession.handler_mode === 'human'
                        ? `Relais humain (${selectedSession.assigned_admin_email || 'Admin'})`
                        : 'Conciergerie interne VoltAxis'}
                    </span>{' '}
                    · Page : {selectedSession.current_page}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {selectedSession.handler_mode === 'ai' ? (
                    <button
                      type="button"
                      onClick={() => void handleTakeover(selectedSession.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] whitespace-nowrap"
                    >
                      <Headset className="w-3.5 h-3.5" />
                      <span>Prendre le relais</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleHandback(selectedSession.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] whitespace-nowrap"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>Retourner le relais à l’IA</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-md max-w-[85%] ${
                      m.sender_type === 'admin'
                        ? 'bg-[#111111] text-white ml-auto'
                        : m.sender_type === 'system'
                          ? 'bg-[#FFF5F5] border border-[#E82127]/20 text-[#111111] mx-auto text-center max-w-full'
                          : m.sender_type === 'user'
                            ? 'bg-[#F4F4F4] text-[#111111]'
                            : 'bg-white border border-black/10 text-[#111111]'
                    }`}
                  >
                    <p className="text-[10px] opacity-70 mb-1 font-semibold">
                      {m.sender_name || m.sender_type} · {new Date(m.created_at).toLocaleTimeString('fr-FR')}
                    </p>
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendReply} className="p-3 border-t border-black/10 flex items-center gap-2 bg-white">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Répondre directement au visiteur (active automatiquement le relais humain)..."
                  className="flex-1 px-3 py-2 text-xs border border-black/15 rounded-md focus:outline-none focus:border-[#111111]"
                />
                <button
                  type="submit"
                  disabled={sending || !replyText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] disabled:opacity-40 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Envoi...' : 'Répondre'}</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
