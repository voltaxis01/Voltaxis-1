import { Router, type Request } from 'express';
import { z } from 'zod';
import { broadcastAdminAlert, broadcastChatEvent } from '../lib/chatRealtime.ts';
import { getSupabaseAdminClient, getSupabaseAnonClient, isSupabaseConfigured } from '../lib/supabase.ts';
import { type AuthenticatedRequest, requireRbacRole, requireSupabaseAuth } from './auth.ts';
import {
  inspectMessageConfidentiality,
  processConciergeQuery,
  resolveUserConciergeContext,
} from './conciergeEngine.ts';
import type { ChatActionWidget, ChatMessageRecord, ChatSessionRecord } from '../../shared/types.ts';

// Multi-language profanity & personal-insult guard
const INSULT_PATTERNS: RegExp[] = [
  /\b(connard|connasse|encul[eé]|salope|pute|putain|batard|bâtard|fdp|ntm|nique|abruti|idiot|imb[eé]cile|merde|cr[eé]tin|tocard|bouffon|ordure|d[eé]bile|tare|taré)\b/i,
  /\b(fuck|fucking|shit|bitch|asshole|bastard|idiot|moron|stupid|dumbass|motherfucker|retard|cunt|dickhead|slut)\b/i,
  /\b(gilipollas|cabr[oó]n|hijo de puta|idiota|imb[eé]cil|est[uú]pido|mierda|pendejo|puta)\b/i,
  /\b(arschloch|schei[sß]e|wichser|hurensohn|vollidiot|bl[oö]dmann|dummkopf)\b/i,
];

export function detectAbusiveMessage(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;
  return INSULT_PATTERNS.some((rx) => rx.test(normalized));
}

export function detectTextLanguage(text: string, fallback = 'fr'): string {
  const s = text.toLowerCase();
  // Non-Latin scripts first (unambiguous across Asia & Africa)
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) return 'ja';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';

  // Portuguese cues (Americas — distinctive Portuguese chars/words only)
  if (
    /[ãõ]/i.test(s) ||
    /\b(olá|obrigado|obrigada|quero|preço|veículo|você|voce|bom\s*dia|boa\s*tarde|não)\b/i.test(
      s,
    )
  ) {
    return 'pt';
  }
  // Italian cues (Europe — distinctive Italian words only)
  if (
    /\b(ciao|buongiorno|buonasera|vorrei|prezzo|veicolo|ricarica|grazie|per\s*favore|posso|perch[eé]|migliore)\b/i.test(
      s,
    )
  ) {
    return 'it';
  }
  // Swahili cues (Africa)
  if (
    /\b(habari|jambo|asante|tafadhali|bei|gari|magari|msaada|nataka|vipi|chaji|uwekezaji)\b/i.test(s)
  ) {
    return 'sw';
  }
  // Hausa cues (Africa)
  if (
    /\b(sannu|barka|nagode|nawa|mota|motoci|taimako|ina\s*so|yaya|caji|zuba\s*jari)\b/i.test(s)
  ) {
    return 'ha';
  }
  // Oceania cues (Māori, Fijian, Samoan)
  if (/\b(kia\s*ora|tēnā\s*koe|tena\s*koe|haere\s*mai|waka|whirihora|kōrero)\b/i.test(s)) return 'mi';
  if (/\b(bula|vinaka|motoka|yacana|veivuke)\b/i.test(s)) return 'fj';
  if (/\b(talofa|fa[ʻ']afetai|ta[ʻ']avale|fesoasoani)\b/i.test(s)) return 'sm';

  // Spanish cues
  if (
    /[¿¡áíóúñ]/i.test(s) ||
    /\b(hola|quiero|como|cuanto|cuánto|precio|coche|vehiculo|vehículo|ayuda|inversion|inversión|gracias|buenos|buenas|eres|esta|está|por\s*favor|para|con|los|las|una|uno|usted|puedo|donde|dónde|que|qué)\b/i.test(
      s,
    )
  ) {
    return 'es';
  }
  // German cues
  if (
    /[äöüß]/i.test(s) ||
    /\b(hallo|wie|preis|auto|fahrzeug|hilfe|kaufen|aktie|danke|guten|welche|ist|sind|bitte|nicht|einen|einer|kann|haben|beratung|bezahlen|du|dir|dich|dummkopf|das|der|die|ein|eine)\b/i.test(
      s,
    )
  ) {
    return 'de';
  }
  // French cues (accents & common French words)
  if (
    /[àâçéèêëîïôùûü]/i.test(s) ||
    /\b(bonjour|salut|prix|voiture|véhicule|combien|merci|aide|investir|payer|acompte|comment|pourquoi|avec|votre|notre|est|sont|suis|faire|le|la|les|des|un|une|du|dans|sur|pour|je|vous|nous)\b/i.test(
      s,
    )
  ) {
    return 'fr';
  }
  // English cues (distinctive English function words)
  if (
    /\b(hello|hi|how|what|why|when|where|which|price|car|vehicle|buy|help|thanks|thank|please|much|many|can|want|would|could|advisor|stock|shares|invest|payment|deposit|the|this|that|with|for|you|your|is|are)\b/i.test(
      s,
    )
  ) {
    return 'en';
  }
  return fallback;
}

function getBoundaryReply(lang: string): { text: string; suggestions: string[] } {
  switch (lang) {
    case 'fr':
      return {
        text: 'Je reste à votre écoute avec bienveillance et courtoisie pour répondre à toute question constructive sur nos véhicules, la recharge, le paiement sécurisé ou le suivi Tesla/SpaceX. Nous pouvons poursuivre sereinement quand vous le souhaitez.',
        suggestions: [
          'Comparer les modèles Tesla disponibles',
          'Comprendre MY TESLA PLAN et le paiement MetaMask',
          'Échanger avec un conseiller',
        ],
      };
    case 'es':
      return {
        text: 'Estoy aquí para atenderle con cordialidad y respeto sobre los vehículos VoltAxis, la recarga, los planes de adquisición o el seguimiento de TSLA y SpaceX. Podemos continuar con total serenidad cuando lo desee.',
        suggestions: [
          'Ver modelos Tesla disponibles',
          'Explicar el plan por cuotas',
          'Hablar con un asesor',
        ],
      };
    case 'pt':
      return {
        text: 'Estou à disposição com cordialidade para ajudar com veículos Tesla, carregamento, planos MY TESLA PLAN ou mercados TSLA e SpaceX. Podemos continuar tranquilamente quando desejar.',
        suggestions: ['Ver modelos Tesla disponíveis', 'Como funciona o MY TESLA PLAN?', 'Falar com um consultor'],
      };
    case 'de':
      return {
        text: 'Ich stehe Ihnen gerne höflich und konstruktiv für alle Fragen zu VoltAxis-Fahrzeugen, Laden, Zahlungsplänen oder TSLA/SpaceX zur Verfügung. Lassen Sie uns gerne sachlich fortfahren.',
        suggestions: [
          'Verfügbare Tesla-Modelle ansehen',
          'Wie funktioniert MY TESLA PLAN?',
          'Mit einem Berater sprechen',
        ],
      };
    case 'it':
      return {
        text: 'Sono a disposizione con cortesia per rispondere a ogni domanda su veicoli Tesla, ricarica, MY TESLA PLAN o mercati TSLA e SpaceX. Continuiamo pure con calma quando desidera.',
        suggestions: ['Confronta i modelli Tesla', 'Come funziona MY TESLA PLAN?', 'Parla con un consulente'],
      };
    case 'ar':
      return {
        text: 'أرحب بكم بكل احترام لمساعدتكم في جميع الاستفسارات حول سيارات Tesla والشحن والطاقة أو خطة MY TESLA PLAN. يمكننا المتابعة بهدوء متى شئتم.',
        suggestions: ['Compare Tesla models available', 'How does MY TESLA PLAN work?', 'Connect with an advisor'],
      };
    default:
      return {
        text: 'I am here to assist you warmly and respectfully with any question regarding VoltAxis vehicles, charging & energy, acquisition plans, or TSLA/SpaceX market tracking. Let us continue calmly whenever you are ready.',
        suggestions: [
          'Compare Tesla models available',
          'How does MY TESLA PLAN work?',
          'Connect with an advisor',
        ],
      };
  }
}

function getHumanWaitingAck(lang: string): string {
  switch (lang) {
    case 'fr':
      return 'Message transmis en direct à votre conseiller VoltAxis. L’échange avec notre équipe est actif.';
    case 'es':
      return 'Mensaje enviado en directo a su asesor VoltAxis, quien gestiona esta conversación ahora.';
    case 'pt':
      return 'Mensagem enviada ao vivo para o seu consultor VoltAxis.';
    case 'de':
      return 'Nachricht live an Ihren VoltAxis-Berater übermittelt.';
    case 'it':
      return 'Messaggio inviato in diretta al tuo consulente VoltAxis.';
    case 'ar':
      return 'تم إرسال رسالتك مباشرة إلى مستشار VoltAxis.';
    default:
      return 'Message delivered live to your VoltAxis advisor. They are currently assisting you directly in this chat.';
  }
}

async function extractOptionalUser(req: Request): Promise<{ id: string; email: string } | null> {
  if (!isSupabaseConfigured()) return null;
  const authHeader = req.headers.authorization;
  const token =
    (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null) ||
    (typeof req.cookies?.va_sb_token === 'string' ? req.cookies.va_sb_token : null);
  if (!token) return null;
  try {
    const anon = getSupabaseAnonClient();
    const { data } = anon ? await anon.auth.getUser(token) : { data: { user: null } };
    if (!data.user) return null;
    return { id: data.user.id, email: data.user.email ?? '' };
  } catch {
    return null;
  }
}

function unpackMessageWidget(msg: ChatMessageRecord): ChatMessageRecord {
  if (msg.meta_note && msg.meta_note.startsWith('WIDGET:')) {
    try {
      const widget = JSON.parse(msg.meta_note.slice(7)) as ChatActionWidget;
      return {
        ...msg,
        action_widget: widget,
        meta_note: null,
      };
    } catch {
      return msg;
    }
  }
  return msg;
}

const unifiedChatSchema = z.object({
  sessionId: z.string().uuid().optional().nullable(),
  message: z.string().min(1).max(2000),
  assistantMode: z.enum(['unified', 'automotive', 'financial']).default('unified'),
  currentPage: z.string().max(120).default('/'),
  siteLanguage: z.string().max(10).default('fr'),
  visitorName: z.string().max(100).optional(),
  visitorEmail: z.string().email().optional().nullable(),
  vehicleSlug: z.string().max(80).optional().nullable(),
  selectedDossierNumber: z.string().max(60).optional().nullable(),
});

const legacyChatSchema = z.object({
  message: z.string().min(1).max(2000),
});

export function createAiRouter(): Router {
  const router = Router();

  // Unified intelligent internal concierge chat with DB persistence, WebSocket broadcast & human takeover
  router.post('/ai/chat', async (req, res) => {
    const parsed = unifiedChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Message invalide.' });
      return;
    }

    const adminClient = getSupabaseAdminClient();
    const authUser = await extractOptionalUser(req);
    const {
      message,
      assistantMode,
      currentPage,
      siteLanguage,
      visitorName,
      visitorEmail,
      vehicleSlug,
      selectedDossierNumber,
    } = parsed.data;
    const isVehicleInit =
      message === '__VEHICLE_AGENT_INIT__' || message.startsWith('__ACCESSORY_AGENT_INIT__:');
    const msgLang = isVehicleInit
      ? siteLanguage || 'fr'
      : detectTextLanguage(message, siteLanguage || 'fr');

    // Resolve rich user context (role, orders, plan, next installment, saved configs, staff metrics)
    const userCtx = await resolveUserConciergeContext(authUser?.id ?? null, authUser?.email ?? null);

    let session: ChatSessionRecord | null = null;
    if (adminClient && parsed.data.sessionId) {
      const { data } = await adminClient
        .from('chat_sessions')
        .select('*')
        .eq('id', parsed.data.sessionId)
        .maybeSingle();
      if (data) session = data as ChatSessionRecord;
    }

    if (adminClient && !session) {
      const resolvedName =
        userCtx.fullName ||
        visitorName?.trim() ||
        authUser?.email?.split('@')[0] ||
        'Visiteur VoltAxis';
      const { data: created, error: createErr } = await adminClient
        .from('chat_sessions')
        .insert({
          user_id: authUser?.id ?? null,
          visitor_name: resolvedName,
          visitor_email: visitorEmail || authUser?.email || null,
          detected_language: msgLang,
          site_language: siteLanguage,
          current_page: currentPage,
          assistant_mode: assistantMode,
          handler_mode: 'ai',
          status: 'ai_active',
          last_message_preview: message.slice(0, 140),
          last_message_at: new Date().toISOString(),
        })
        .select()
        .single();
      if (!createErr && created) {
        session = created as ChatSessionRecord;
        broadcastAdminAlert({ type: 'session:new', session });
      }
    }

    const sessionId = session?.id ?? parsed.data.sessionId ?? null;

    // Persist user message immediately (unless it is the internal vehicle-card init trigger)
    let savedUserMsg: ChatMessageRecord | null = null;
    if (adminClient && sessionId && !isVehicleInit) {
      const { data: uMsg } = await adminClient
        .from('chat_messages')
        .insert({
          session_id: sessionId,
          sender_type: 'user',
          sender_name: session?.visitor_name || visitorName || 'Vous',
          content: message,
          detected_language: msgLang,
        })
        .select()
        .single();
      if (uMsg) {
        savedUserMsg = uMsg as ChatMessageRecord;
        broadcastChatEvent(sessionId, { type: 'message:new', message: savedUserMsg, session });
      }

      await adminClient
        .from('chat_sessions')
        .update({
          detected_language: msgLang,
          site_language: siteLanguage,
          current_page: currentPage,
          assistant_mode: assistantMode,
          last_message_preview: message.slice(0, 140),
          last_message_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionId);
    }

    // 1. If human Advisor has taken over the conversation, wait for human reply (except vehicle init preview)
    if (session?.handler_mode === 'human' && !isVehicleInit) {
      const ackText = getHumanWaitingAck(msgLang);
      res.json({
        sessionId,
        handlerMode: 'human',
        status: session.status,
        detectedLanguage: msgLang,
        reply: null,
        systemNotice: ackText,
        anticipatorySuggestions: [],
        userRole: userCtx.isStaff ? 'staff' : userCtx.isAuthenticated ? 'customer' : 'guest',
      });
      return;
    }

    // 2. Strict Confidentiality & Security Firewall
    const secResult = inspectMessageConfidentiality(message, msgLang);
    if (secResult.blocked && secResult.warningMessage) {
      if (adminClient && sessionId) {
        const metaVal = secResult.widget ? 'WIDGET:' + JSON.stringify(secResult.widget) : 'Alerte sécurité';
        const { data: secMsg } = await adminClient
          .from('chat_messages')
          .insert({
            session_id: sessionId,
            sender_type: 'system',
            sender_name: 'Sécurité VoltAxis',
            content: secResult.warningMessage,
            detected_language: msgLang,
            suggestions: ['Consulter la politique de sécurité', 'Parler à un conseiller'],
            meta_note: metaVal,
            is_blocked_warning: true,
          })
          .select()
          .single();

        if (secMsg) {
          const unpacked = unpackMessageWidget(secMsg as ChatMessageRecord);
          broadcastChatEvent(sessionId, { type: 'message:new', message: unpacked, session });
        }
      }

      res.json({
        sessionId,
        handlerMode: 'ai',
        status: session?.status ?? 'ai_active',
        detectedLanguage: msgLang,
        reply: secResult.warningMessage,
        anticipatorySuggestions: ['Consulter la politique de sécurité', 'Parler à un conseiller'],
        recommendedPath: '/rgpd',
        actionWidget: secResult.widget,
        isSecurityBlocked: true,
        userRole: userCtx.isStaff ? 'staff' : userCtx.isAuthenticated ? 'customer' : 'guest',
      });
      return;
    }

    // 3. Strict Anti-Insult Guard: never reply to insults or escalate conflict
    if (detectAbusiveMessage(message)) {
      const boundary = getBoundaryReply(msgLang);
      let warningCount = 1;

      if (adminClient && sessionId) {
        const { data: prevWarnings } = await adminClient
          .from('chat_messages')
          .select('id')
          .eq('session_id', sessionId)
          .eq('is_blocked_warning', true);
        warningCount = (prevWarnings?.length ?? 0) + 1;

        const { data: concMsg } = await adminClient
          .from('chat_messages')
          .insert({
            session_id: sessionId,
            sender_type: 'ai',
            sender_name: 'Conciergerie VoltAxis',
            content: boundary.text,
            detected_language: msgLang,
            suggestions: boundary.suggestions,
            meta_note: 'Modération courtoise · Aucun engagement sur les insultes',
            is_blocked_warning: true,
          })
          .select()
          .single();

        if (concMsg) {
          broadcastChatEvent(sessionId, { type: 'message:new', message: concMsg });
        }

        if (warningCount >= 2) {
          const { data: notif } = await adminClient
            .from('admin_notifications')
            .insert({
              session_id: sessionId,
              notification_type: 'insult_guard',
              title: 'Alerte modération chat',
              body: `Propos inappropriés répétés dans la discussion de ${session?.visitor_name ?? 'Visiteur'}.`,
            })
            .select()
            .single();
          if (notif) {
            broadcastAdminAlert({ type: 'notification:new', notification: notif, session });
          }
        }
      }

      res.json({
        sessionId,
        handlerMode: 'ai',
        status: session?.status ?? 'ai_active',
        detectedLanguage: msgLang,
        reply: boundary.text,
        anticipatorySuggestions: boundary.suggestions,
        recommendedPath: '',
        isInsultBlocked: true,
        userRole: userCtx.isStaff ? 'staff' : userCtx.isAuthenticated ? 'customer' : 'guest',
      });
      return;
    }

    // 4. Deterministic Context-Aware Triple-Expertise Concierge Engine
    const result = await processConciergeQuery(
      message,
      msgLang,
      userCtx,
      currentPage,
      assistantMode,
      {
        vehicleSlug,
        selectedDossierNumber,
      },
    );

    let updatedStatus = session?.status ?? 'ai_active';
    if (result.needsHumanEscalation && adminClient && sessionId) {
      updatedStatus = 'escalated';
      await adminClient
        .from('chat_sessions')
        .update({
          status: 'escalated',
          blocked_reason: result.escalationReason || 'Relais conseiller demandé par l’utilisateur',
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionId);

      const { data: notif } = await adminClient
        .from('admin_notifications')
        .insert({
          session_id: sessionId,
          notification_type: 'human_requested',
          title: 'Relais conseiller demandé',
          body: `${session?.visitor_name ?? 'Visiteur'} souhaite échanger avec un conseiller : "${message.slice(0, 120)}"`,
        })
        .select()
        .single();

      if (notif) {
        broadcastAdminAlert({ type: 'notification:new', notification: notif, session });
      }
    }

    if (adminClient && sessionId) {
      const metaVal = result.actionWidget ? 'WIDGET:' + JSON.stringify(result.actionWidget) : null;
      const { data: savedReply } = await adminClient
        .from('chat_messages')
        .insert({
          session_id: sessionId,
          sender_type: 'ai',
          sender_name: `${result.agentName} · VoltAxis`,
          content: result.reply,
          detected_language: result.detectedLanguage,
          suggestions: result.anticipatorySuggestions,
          meta_note: metaVal,
          is_blocked_warning: false,
        })
        .select()
        .single();

      await adminClient
        .from('chat_sessions')
        .update({
          detected_language: result.detectedLanguage,
          last_message_preview: result.reply.slice(0, 140),
          last_message_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionId);

      if (savedReply) {
        const unpacked = unpackMessageWidget(savedReply as ChatMessageRecord);
        broadcastChatEvent(sessionId, {
          type: 'message:new',
          message: unpacked,
          sessionStatus: updatedStatus,
        });
      }
    }

    res.json({
      sessionId,
      handlerMode: session?.handler_mode ?? 'ai',
      status: updatedStatus,
      agentName: result.agentName,
      agentRoleTitle: result.agentRoleTitle,
      detectedLanguage: result.detectedLanguage,
      reply: result.reply,
      anticipatorySuggestions: result.anticipatorySuggestions,
      recommendedPath: result.recommendedPath,
      actionWidget: result.actionWidget,
      escalated: result.needsHumanEscalation,
      userRole: userCtx.isStaff ? 'staff' : userCtx.isAuthenticated ? 'customer' : 'guest',
    });
  });

  // Load current session transcript & handler mode for visitor sync
  router.get('/chat/sessions/:sessionId', async (req, res) => {
    const adminClient = getSupabaseAdminClient();
    if (!adminClient) {
      res.json({ session: null, messages: [] });
      return;
    }

    const { data: session } = await adminClient
      .from('chat_sessions')
      .select('*')
      .eq('id', req.params.sessionId)
      .maybeSingle();

    if (!session) {
      res.status(404).json({ error: 'Session de chat introuvable.' });
      return;
    }

    const { data: messages } = await adminClient
      .from('chat_messages')
      .select('*')
      .eq('session_id', req.params.sessionId)
      .order('created_at', { ascending: true });

    const unpackedMessages = (messages ?? []).map((m: any) =>
      unpackMessageWidget(m as ChatMessageRecord),
    );

    res.json({ session, messages: unpackedMessages });
  });

  // Manual visitor escalation ("Signaler un blocage / Demander un conseiller")
  router.post('/chat/sessions/:sessionId/escalate', async (req, res) => {
    const schema = z.object({
      reason: z.string().max(300).optional(),
      language: z.string().max(10).default('fr'),
    });
    const parsed = schema.safeParse(req.body ?? {});
    const reason = parsed.success ? parsed.data.reason || 'Demande manuelle de relais conseiller' : 'Relais demandé';
    const lang = parsed.success ? parsed.data.language : 'fr';

    const adminClient = getSupabaseAdminClient();
    if (!adminClient) {
      res.status(503).json({ error: 'Service momentanément indisponible.' });
      return;
    }

    const { data: session, error: sessErr } = await adminClient
      .from('chat_sessions')
      .update({
        status: 'escalated',
        blocked_reason: reason,
        updated_at: new Date().toISOString(),
      })
      .eq('id', req.params.sessionId)
      .select()
      .maybeSingle();

    if (sessErr || !session) {
      res.status(404).json({ error: 'Session de chat introuvable.' });
      return;
    }

    const noticeByLang: Record<string, string> = {
      en: 'Your request has been sent live to our VoltAxis advisory team. A dedicated advisor can take over this chat at any moment.',
      es: 'Su solicitud se ha transmitido en directo a nuestro equipo VoltAxis. Un asesor especializado puede intervenir en este chat en cualquier momento.',
      pt: 'Sua solicitação foi enviada ao vivo para nossa equipe VoltAxis. Um consultor dedicado pode assumir este atendimento a qualquer momento.',
      de: 'Ihre Anfrage wurde live an unser VoltAxis-Team übermittelt. Ein Berater kann dieses Gespräch jederzeit übernehmen.',
      it: 'La tua richiesta è stata inviata in diretta al team VoltAxis. Un consulente può prendere in carico la chat in qualsiasi momento.',
      ar: 'تم إرسال طلبك مباشرة إلى فريق VoltAxis. يمكن لمستشار مختص الرد عليك هنا في أي لحظة.',
      zh: '您的请求已实时发送至 VoltAxis 顾问团队，专属顾问可随时接入对话。',
      ja: 'お問い合わせは VoltAxis チームへリアルタイムに送信されました。専任アドバイザーがいつでも対応可能です。',
      hi: 'आपका अनुरोध हमारी VoltAxis सलाहकार टीम को लाइव भेज दिया गया है।',
      fr: 'Votre demande a bien été transmise en direct à notre équipe VoltAxis. Un conseiller dédié peut prendre le relais ici même à tout moment.',
    };

    const { data: sysMsg } = await adminClient
      .from('chat_messages')
      .insert({
        session_id: session.id,
        sender_type: 'system',
        sender_name: 'Notification VoltAxis',
        content: noticeByLang[lang] || noticeByLang.fr,
        detected_language: lang,
        meta_note: 'Alerte transmise à l’équipe',
      })
      .select()
      .single();

    const { data: notif } = await adminClient
      .from('admin_notifications')
      .insert({
        session_id: session.id,
        notification_type: 'human_requested',
        title: 'Demande de prise de relais humain',
        body: `${session.visitor_name} a demandé un relais humain (${reason}).`,
      })
      .select()
      .single();

    if (sysMsg) {
      broadcastChatEvent(session.id, { type: 'message:new', message: sysMsg, session });
    }
    if (notif) {
      broadcastAdminAlert({ type: 'notification:new', notification: notif, session });
    }

    res.json({ session, notification: notif, systemMessage: sysMsg });
  });

  // ============================================================================
  // ADMIN & SUPER ADMIN LIVE CHAT INBOX, TAKEOVER, REPLY & HANDBACK
  // ============================================================================

  router.get(
    '/admin/chat/sessions',
    requireSupabaseAuth,
    requireRbacRole(['super_admin', 'admin', 'tech_admin', 'support_manager']),
    async (_req: AuthenticatedRequest, res) => {
      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({ error: 'Supabase requis.' });
        return;
      }

      const [sessionsRes, notifsRes] = await Promise.all([
        adminClient
          .from('chat_sessions')
          .select('*')
          .order('last_message_at', { ascending: false })
          .limit(60),
        adminClient
          .from('admin_notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(30),
      ]);

      res.json({
        sessions: sessionsRes.data ?? [],
        notifications: notifsRes.data ?? [],
      });
    },
  );

  router.get(
    '/admin/chat/sessions/:sessionId',
    requireSupabaseAuth,
    requireRbacRole(['super_admin', 'admin', 'tech_admin', 'support_manager']),
    async (req: AuthenticatedRequest, res) => {
      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({ error: 'Supabase requis.' });
        return;
      }

      const [sessRes, msgRes] = await Promise.all([
        adminClient.from('chat_sessions').select('*').eq('id', req.params.sessionId).maybeSingle(),
        adminClient
          .from('chat_messages')
          .select('*')
          .eq('session_id', req.params.sessionId)
          .order('created_at', { ascending: true }),
      ]);

      if (!sessRes.data) {
        res.status(404).json({ error: 'Session introuvable.' });
        return;
      }

      const unpacked = (msgRes.data ?? []).map((m: any) =>
        unpackMessageWidget(m as ChatMessageRecord),
      );

      res.json({ session: sessRes.data, messages: unpacked });
    },
  );

  router.post(
    '/admin/chat/sessions/:sessionId/takeover',
    requireSupabaseAuth,
    requireRbacRole(['super_admin', 'admin', 'tech_admin', 'support_manager']),
    async (req: AuthenticatedRequest, res) => {
      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({ error: 'Supabase requis.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const { data: session, error } = await adminClient
        .from('chat_sessions')
        .update({
          handler_mode: 'human',
          status: 'human_takeover',
          assigned_admin_id: req.user!.id,
          assigned_admin_email: req.user!.email,
          updated_at: nowIso,
        })
        .eq('id', req.params.sessionId)
        .select()
        .maybeSingle();

      if (error || !session) {
        res.status(404).json({ error: 'Session introuvable.' });
        return;
      }

      await adminClient
        .from('admin_notifications')
        .update({ is_read: true, resolved_by: req.user!.id })
        .eq('session_id', session.id);

      const { data: sysMsg } = await adminClient
        .from('chat_messages')
        .insert({
          session_id: session.id,
          sender_type: 'system',
          sender_name: 'Relais en direct',
          content: 'Un conseiller VoltAxis vient de prendre le relais en direct sur cette discussion pour vous accompagner.',
          meta_note: 'Mode Humain actif',
        })
        .select()
        .single();

      await adminClient.from('audit_logs').insert({
        actor_id: req.user!.id,
        actor_role: req.user!.roles[0] ?? 'admin',
        action: 'CHAT_HUMAN_TAKEOVER',
        target_table: 'chat_sessions',
        target_id: session.id,
        details: { visitorName: session.visitor_name },
      });

      broadcastChatEvent(session.id, {
        type: 'handoff:takeover',
        session,
        message: sysMsg,
      });

      res.json({ session, systemMessage: sysMsg });
    },
  );

  router.post(
    '/admin/chat/sessions/:sessionId/reply',
    requireSupabaseAuth,
    requireRbacRole(['super_admin', 'admin', 'tech_admin', 'support_manager']),
    async (req: AuthenticatedRequest, res) => {
      const schema = z.object({ content: z.string().min(1).max(2000) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Message vide ou trop long.' });
        return;
      }

      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({ error: 'Supabase requis.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const { data: session } = await adminClient
        .from('chat_sessions')
        .update({
          handler_mode: 'human',
          status: 'human_takeover',
          assigned_admin_id: req.user!.id,
          assigned_admin_email: req.user!.email,
          last_message_preview: parsed.data.content.slice(0, 140),
          last_message_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', req.params.sessionId)
        .select()
        .maybeSingle();

      if (!session) {
        res.status(404).json({ error: 'Session introuvable.' });
        return;
      }

      const senderLabel = 'Conseiller VoltAxis';

      const { data: adminMsg, error: msgErr } = await adminClient
        .from('chat_messages')
        .insert({
          session_id: session.id,
          sender_type: 'admin',
          sender_name: senderLabel,
          content: parsed.data.content.trim(),
          detected_language: session.detected_language,
          meta_note: 'Réponse directe conseiller',
        })
        .select()
        .single();

      if (msgErr) {
        res.status(500).json({ error: msgErr.message });
        return;
      }

      broadcastChatEvent(session.id, {
        type: 'message:new',
        session,
        message: adminMsg,
      });

      res.status(201).json({ session, message: adminMsg });
    },
  );

  router.post(
    '/admin/chat/sessions/:sessionId/handback',
    requireSupabaseAuth,
    requireRbacRole(['super_admin', 'admin', 'tech_admin', 'support_manager']),
    async (req: AuthenticatedRequest, res) => {
      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({ error: 'Supabase requis.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const { data: session, error } = await adminClient
        .from('chat_sessions')
        .update({
          handler_mode: 'ai',
          status: 'ai_active',
          blocked_reason: null,
          updated_at: nowIso,
        })
        .eq('id', req.params.sessionId)
        .select()
        .maybeSingle();

      if (error || !session) {
        res.status(404).json({ error: 'Session introuvable.' });
        return;
      }

      const { data: sysMsg } = await adminClient
        .from('chat_messages')
        .insert({
          session_id: session.id,
          sender_type: 'system',
          sender_name: 'Conciergerie VoltAxis',
          content:
            'Notre conseiller vient de réactiver la conciergerie interne VoltAxis qui conserve l’historique complet de notre échange.',
          meta_note: 'Mode Concierge actif',
        })
        .select()
        .single();

      await adminClient.from('audit_logs').insert({
        actor_id: req.user!.id,
        actor_role: req.user!.roles[0] ?? 'admin',
        action: 'CHAT_HANDBACK_TO_CONCIERGE',
        target_table: 'chat_sessions',
        target_id: session.id,
        details: { visitorName: session.visitor_name },
      });

      broadcastChatEvent(session.id, {
        type: 'handoff:handback',
        session,
        message: sysMsg,
      });

      res.json({ session, systemMessage: sysMsg });
    },
  );

  router.post(
    '/admin/chat/notifications/:id/read',
    requireSupabaseAuth,
    requireRbacRole(['super_admin', 'admin', 'tech_admin', 'support_manager']),
    async (req: AuthenticatedRequest, res) => {
      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({ error: 'Supabase requis.' });
        return;
      }
      await adminClient
        .from('admin_notifications')
        .update({ is_read: true, resolved_by: req.user!.id })
        .eq('id', req.params.id);
      res.json({ ok: true });
    },
  );

  // Backward-compatible legacy endpoints (/ai/automotive & /ai/financial)
  router.post('/ai/automotive', async (req, res) => {
    const parsed = legacyChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Question invalide.' });
      return;
    }
    const lang = detectTextLanguage(parsed.data.message);
    if (detectAbusiveMessage(parsed.data.message)) {
      const b = getBoundaryReply(lang);
      res.json({ reply: b.text, anticipatorySuggestions: b.suggestions, assistant: 'automotive' });
      return;
    }
    const ctx = await resolveUserConciergeContext(null);
    const result = await processConciergeQuery(parsed.data.message, lang, ctx, '/vehicules', 'automotive');
    res.json({
      reply: result.reply,
      anticipatorySuggestions: result.anticipatorySuggestions,
      assistant: 'automotive',
      sourceDate: '2026-12-01',
      actionWidget: result.actionWidget,
    });
  });

  router.post('/ai/financial', async (req, res) => {
    const parsed = legacyChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Question invalide.' });
      return;
    }
    const lang = detectTextLanguage(parsed.data.message);
    if (detectAbusiveMessage(parsed.data.message)) {
      const b = getBoundaryReply(lang);
      res.json({ reply: b.text, anticipatorySuggestions: b.suggestions, assistant: 'financial' });
      return;
    }
    const ctx = await resolveUserConciergeContext(null);
    const result = await processConciergeQuery(parsed.data.message, lang, ctx, '/investissement', 'financial');
    res.json({
      reply: result.reply,
      anticipatorySuggestions: result.anticipatorySuggestions,
      assistant: 'financial',
      actionWidget: result.actionWidget,
    });
  });

  return router;
}
