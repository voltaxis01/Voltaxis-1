import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calculator,
  Car,
  CreditCard,
  ExternalLink,
  FolderKanban,
  Headset,
  MessageSquare,
  Send,
  Shield,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import type {
  ChatActionWidget,
  ChatHandlerMode,
  ChatMessageRecord,
  ChatSessionStatus,
  VehicleModel,
} from '../../shared/types';
import { DEFAULT_CONCIERGE_AGENT, getAgentForVehicle } from '../../shared/vehicleAgents';
import { usePlatform } from '../context/PlatformContext';
import { AnimatedTrendSparkline, LivePulseDot } from './LiveMarketVisuals';
import { VehicleImage } from './VehicleImage';

const SESSION_STORAGE_KEY = 'va_chat_session_id';

interface UiChatMessage {
  id: string;
  senderType: 'user' | 'ai' | 'admin' | 'system';
  senderName: string;
  text: string;
  meta?: string;
  suggestions?: string[];
  recommendedPath?: string;
  actionWidget?: ChatActionWidget | null;
}

const DEFAULT_WELCOME_MESSAGES: Record<'automotive' | 'financial', UiChatMessage> = {
  automotive: {
    id: 'welcome-auto',
    senderType: 'ai',
    senderName: `${DEFAULT_CONCIERGE_AGENT.name} · VoltAxis`,
    text: 'Bonjour et bienvenue sur la Conciergerie VoltAxis (15 langues · États-Unis & France). Je réponds avec précision sur toute la gamme 2026 (Model Y Juniper, Model 3 Highland, Roadster Pack SpaceX, Occasions Certifiées), la recharge US/FR (Wall Connector, Superchargeurs V4, Marque Blanche), Powerwall 3, Megapack, les actualités et votre dossier.',
    meta: 'Conciergerie experte VoltAxis · États-Unis & France',
    suggestions: [
      'Comparer Model Y Juniper et Model 3 Highland',
      'Wall Connector NACS (US), Superchargeurs V4 & Marque Blanche',
      'Powerwall 3 (13,5 kWh) & Megapack : specs et tarifs',
      'Actualités Robotaxi, Roadster Pack SpaceX & 15 langues',
    ],
  },
  financial: {
    id: 'welcome-fin',
    senderType: 'ai',
    senderName: `${DEFAULT_CONCIERGE_AGENT.name} · VoltAxis`,
    text: 'Bonjour et bienvenue sur l’Observatoire Marchés TSLA & SpaceX. Je maîtrise la valorisation détaillée, les dépôts SEC EDGAR, la conversion en actions au cours de la seconde et les mécaniques d’ordres sur le NASDAQ (CTO, cours limité, horaires), en toute indépendance de vos achats véhicules.',
    meta: 'NASDAQ TSLA & SPCX · Données institutionnelles & transactions',
    suggestions: [
      'Combien d’actions TSLA ou SPCX pour 2 500 € ?',
      'Valorisation détaillée SpaceX (IPO, Starlink & SEC)',
      'Comment passer un ordre limité sur NASDAQ (CTO vs PEA) ?',
      'Comparer TSLA & SpaceX sur 1 an',
    ],
  },
};

const PRIVATE_KEY_HEX_RX = /\b(0x[a-fA-F0-9]{64})\b/;
const SEED_PHRASE_WORDS_RX =
  /\b(mnemonic|seed phrase|phrase secrète|clé privée|private key|recovery phrase|12 mots|24 mots)\b/i;

function InChatPlanSimulator({
  widget,
  onStartAcquisition,
}: {
  widget: Extract<ChatActionWidget, { type: 'plan_simulator' }>;
  onStartAcquisition: (priceEur: number) => void;
}) {
  const [depositPct, setDepositPct] = useState<number>(widget.defaultDepositPct || 25);
  const [months, setMonths] = useState<number>(widget.defaultMonths || 36);

  const depositEur = Math.round((widget.vehiclePriceEur * depositPct) / 100);
  const remainingEur = Math.max(0, widget.vehiclePriceEur - depositEur);
  const monthlyEur = Math.round(remainingEur / months);
  const ethRate = widget.ethEurRate > 0 ? widget.ethEurRate : 3200;
  const depositEth = (depositEur / ethRate).toFixed(4);
  const monthlyEth = (monthlyEur / ethRate).toFixed(4);

  return (
    <div className="mt-2.5 p-3 bg-white border border-black/15 rounded-md space-y-2.5 text-[#111111]">
      <div className="flex items-center justify-between text-[11px] font-semibold">
        <span className="inline-flex items-center gap-1.5 text-[#111111]">
          <Calculator className="w-3.5 h-3.5 text-[#E82127]" />
          <span>Simulateur MY TESLA PLAN · {widget.vehicleModel}</span>
        </span>
        <span className="font-mono text-[#8A8A8A]">0 % intérêt</span>
      </div>

      <div className="space-y-1.5">
        <p className="text-[10px] text-[#8A8A8A] font-medium">Acompte initial souhaité :</p>
        <div className="grid grid-cols-4 gap-1">
          {[15, 25, 35, 50].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => setDepositPct(pct)}
              className={`py-1 text-[11px] font-mono font-semibold rounded border transition-colors ${
                depositPct === pct
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-[#F4F4F4] text-[#111111] border-black/10 hover:border-black/30'
              }`}
            >
              {pct}%
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-[10px] text-[#8A8A8A] font-medium">Durée des versements affectés :</p>
        <div className="grid grid-cols-3 gap-1">
          {[24, 36, 48].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMonths(m)}
              className={`py-1 text-[11px] font-mono font-semibold rounded border transition-colors ${
                months === m
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-[#F4F4F4] text-[#111111] border-black/10 hover:border-black/30'
              }`}
            >
              {m} mois
            </button>
          ))}
        </div>
      </div>

      <div className="p-2 bg-[#F4F4F4] rounded text-[11px] space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[#8A8A8A]">1er Acompte ({depositPct}%)</span>
          <span className="font-mono font-semibold tabular-nums">
            {depositEur.toLocaleString('fr-FR')} € (~{depositEth} ETH)
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-black/10 pt-1">
          <span className="font-semibold text-[#111111]">Mensualité × {months}</span>
          <span className="font-mono font-bold text-[#E82127] tabular-nums">
            {monthlyEur.toLocaleString('fr-FR')} € / mois (~{monthlyEth} ETH)
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onStartAcquisition(widget.vehiclePriceEur)}
        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#E82127] text-white text-[11px] font-semibold rounded hover:bg-[#c81b20] transition-colors"
      >
        <span>Valider cette simulation sur MY TESLA PLAN</span>
        <ArrowRight className="w-3 h-3" />
      </button>
    </div>
  );
}

function InChatLiveMarketCard({
  widget,
  onOpenMarketsPage,
}: {
  widget: Extract<ChatActionWidget, { type: 'market_flash' }>;
  onOpenMarketsPage: () => void;
}) {
  const { liveMarkets, siteSettings } = usePlatform();
  const [period, setPeriod] = useState<'1D' | '1M' | '1Y'>('1D');

  const tslaUp = liveMarkets.tslaLiveChangePct >= 0;
  const spcxUp = liveMarkets.spcxTrendPct >= 0;

  const tslaSeries =
    period === '1D'
      ? liveMarkets.tslaPoints
      : (liveMarkets.tsla?.series[period] || []).map((p) => p.priceUsd);
  const spcxSeries =
    period === '1D'
      ? liveMarkets.spcxPoints
      : (liveMarkets.spcx?.series[period] || []).map((p) => p.priceUsd);

  const cleanPhone = widget.whatsappNumber.replace(/[^0-9]/g, '');
  const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(siteSettings.whatsappPrefill)}`;

  return (
    <div className="mt-2.5 p-2.5 bg-[#111111] text-white border border-black/20 rounded-md space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide">
        <span className="inline-flex items-center gap-1.5 text-white">
          <LivePulseDot isPositive={tslaUp} size="sm" />
          <TrendingUp className="w-3.5 h-3.5 text-[#E82127]" />
          <span>Cours en direct · TSLA & SpaceX</span>
        </span>
        <div className="inline-flex items-center bg-white/10 rounded p-0.5">
          {(['1D', '1M', '1Y'] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setPeriod(tf)}
              className={`px-1.5 py-0.5 text-[9px] font-mono rounded transition-colors ${
                period === tf ? 'bg-white text-[#111111] font-bold' : 'text-white/65 hover:text-white'
              }`}
            >
              {tf === '1D' ? '1J' : tf === '1M' ? '1M' : '1A'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="p-2 bg-white/5 border border-white/10 rounded space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-white/60">NASDAQ: TSLA</span>
            <LivePulseDot isPositive={tslaUp} size="sm" />
          </div>
          <p className="font-mono text-sm font-bold tabular-nums">
            ${liveMarkets.tslaLivePrice.toFixed(2)}
          </p>
          <p className={`text-[10px] font-mono font-semibold tabular-nums ${tslaUp ? 'text-emerald-400' : 'text-[#FF5A5F]'}`}>
            {tslaUp ? '+' : ''}{liveMarkets.tslaLiveChangePct.toFixed(2)}% · Cap ~${widget.tslaMarketCapB}B
          </p>
          <AnimatedTrendSparkline
            points={tslaSeries.length >= 2 ? tslaSeries : liveMarkets.tslaPoints}
            isPositive={tslaUp}
            width={136}
            height={32}
            showLeadDot
            className="w-full"
          />
        </div>

        <div className="p-2 bg-white/5 border border-white/10 rounded space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-white/60">NASDAQ: SPCX</span>
            <LivePulseDot isPositive={spcxUp} size="sm" />
          </div>
          <p className="font-mono text-sm font-bold tabular-nums">
            ${liveMarkets.spcxLivePrice.toFixed(2)}
          </p>
          <p className={`text-[10px] font-mono font-semibold tabular-nums ${spcxUp ? 'text-emerald-400' : 'text-[#FF5A5F]'}`}>
            {spcxUp ? '+' : ''}{liveMarkets.spcxTrendPct.toFixed(2)}% · Cap ~${Math.round(liveMarkets.spcxValuationB)}B
          </p>
          <AnimatedTrendSparkline
            points={spcxSeries.length >= 2 ? spcxSeries : liveMarkets.spcxPoints}
            isPositive={spcxUp}
            width={136}
            height={32}
            showLeadDot
            className="w-full"
          />
        </div>
      </div>

      <p className="text-[10px] text-white/65 leading-snug">
        Catalyseurs : {widget.tslaCatalysts} · {widget.spacexCatalysts}
      </p>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onOpenMarketsPage}
          className="py-1.5 px-2 bg-white text-[#111111] text-[11px] font-semibold rounded hover:bg-white/90 transition-colors"
        >
          Ouvrir Graphiques
        </button>
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="py-1.5 px-2 bg-emerald-600 text-white text-[11px] font-semibold rounded hover:bg-emerald-700 inline-flex items-center justify-center gap-1"
        >
          <span>WhatsApp</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}

function InChatShareConverter({
  widget,
  onOpenMarketsPage,
}: {
  widget: Extract<ChatActionWidget, { type: 'share_converter' }>;
  onOpenMarketsPage: () => void;
}) {
  const { liveMarkets, siteSettings } = usePlatform();
  const [amountEur, setAmountEur] = useState<number>(widget.defaultAmountEur || 2500);
  const [selectedSym, setSelectedSym] = useState<'TSLA' | 'SPCX'>(widget.defaultSymbol || 'TSLA');

  const tslaPrice = liveMarkets.tslaLivePrice || widget.tslaPriceUsd;
  const spcxPrice = liveMarkets.spcxLivePrice || widget.spcxPriceUsd;
  const activePrice = selectedSym === 'SPCX' ? spcxPrice : tslaPrice;
  const amountUsd = amountEur * (widget.eurToUsdRate || 1.08);
  const shares = activePrice > 0 ? amountUsd / activePrice : 0;

  const cleanPhone = (widget.whatsappNumber || siteSettings.whatsappNumber).replace(/[^0-9]/g, '');
  const waText = `${siteSettings.whatsappPrefill || widget.whatsappPrefill} (${amountEur.toLocaleString('fr-FR')} € · ${selectedSym})`;
  const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waText)}`;

  return (
    <div className="mt-2.5 p-3 bg-white border border-black/15 rounded-md space-y-2.5 text-[#111111]">
      <div className="flex items-center justify-between text-[11px] font-semibold">
        <span className="inline-flex items-center gap-1.5">
          <Calculator className="w-3.5 h-3.5 text-[#E82127]" />
          <span>Convertisseur Boursier en direct</span>
        </span>
        <span className="font-mono text-[10px] text-[#8A8A8A]">1 EUR ≈ {widget.eurToUsdRate} USD</span>
      </div>

      <div className="grid grid-cols-2 gap-1">
        {(['TSLA', 'SPCX'] as const).map((sym) => (
          <button
            key={sym}
            type="button"
            onClick={() => setSelectedSym(sym)}
            className={`py-1.5 px-2 text-[11px] font-mono font-semibold rounded border transition-colors ${
              selectedSym === sym
                ? 'bg-[#111111] text-white border-[#111111]'
                : 'bg-[#F4F4F4] text-[#111111] border-black/10 hover:border-black/30'
            }`}
          >
            {sym} (${(sym === 'TSLA' ? tslaPrice : spcxPrice).toFixed(2)})
          </button>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-1">
        {[500, 1500, 2500, 5000].map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setAmountEur(preset)}
            className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors ${
              amountEur === preset
                ? 'bg-[#E82127] text-white border-[#E82127]'
                : 'bg-[#F4F4F4] text-[#111111] border-black/10'
            }`}
          >
            {preset} €
          </button>
        ))}
      </div>

      <div className="p-2 bg-[#F4F4F4] rounded text-[11px] flex items-center justify-between">
        <div>
          <p className="text-[10px] text-[#8A8A8A]">
            {amountEur.toLocaleString('fr-FR')} € (~${Math.round(amountUsd).toLocaleString('fr-FR')} USD)
          </p>
          <p className="font-mono font-bold text-sm text-[#111111] tabular-nums">
            ≈ {shares.toFixed(2)} actions {selectedSym}
          </p>
        </div>
        <LivePulseDot isPositive={(selectedSym === 'TSLA' ? liveMarkets.tslaLiveChangePct : liveMarkets.spcxTrendPct) >= 0} size="sm" />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="py-1.5 px-2 bg-[#E82127] text-white text-[11px] font-semibold rounded hover:bg-[#c81b20] inline-flex items-center justify-center gap-1"
        >
          <span>Investir (WhatsApp)</span>
          <ExternalLink className="w-3 h-3" />
        </a>
        <button
          type="button"
          onClick={onOpenMarketsPage}
          className="py-1.5 px-2 border border-black/20 text-[#111111] text-[11px] font-semibold rounded hover:bg-[#F4F4F4]"
        >
          Salle de Marché
        </button>
      </div>
    </div>
  );
}

function ValuationDeepDiveCard({
  widget,
  onOpenMarketsPage,
}: {
  widget: Extract<ChatActionWidget, { type: 'valuation_deep_dive' }>;
  onOpenMarketsPage: () => void;
}) {
  const positive = widget.changePct >= 0;
  return (
    <div className="mt-2.5 p-3 bg-[#111111] text-white border border-black/20 rounded-md space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-mono text-white/60">NASDAQ : {widget.symbol}</p>
          <p className="font-display text-xs font-bold">{widget.companyName}</p>
        </div>
        <div className="text-right">
          <p className="font-mono text-xs font-bold tabular-nums">${widget.priceUsd.toFixed(2)}</p>
          <p className={`font-mono text-[10px] font-semibold ${positive ? 'text-emerald-400' : 'text-[#FF5A5F]'}`}>
            {positive ? '+' : ''}{widget.changePct.toFixed(2)}% · Cap {widget.marketCapBillionsUsd.toLocaleString('fr-FR')} Md$
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        <div className="p-1.5 bg-white/5 rounded">
          <span className="text-white/60 block">Chiffre d’affaires</span>
          <span className="font-mono font-bold tabular-nums">{widget.revenueBillionsUsd} Md$</span>
        </div>
        <div className="p-1.5 bg-white/5 rounded">
          <span className="text-white/60 block">Résultat op. / Marge</span>
          <span className="font-mono font-bold tabular-nums">
            {widget.operatingIncomeBillionsUsd} Md$ ({widget.operatingMarginPct}%)
          </span>
        </div>
        <div className="p-1.5 bg-white/5 rounded">
          <span className="text-white/60 block">Free Cash Flow</span>
          <span className="font-mono font-bold tabular-nums">{widget.freeCashFlowBillionsUsd} Md$</span>
        </div>
        <div className="p-1.5 bg-white/5 rounded">
          <span className="text-white/60 block">Dette totale</span>
          <span className="font-mono font-bold tabular-nums">{widget.totalDebtBillionsUsd} Md$</span>
        </div>
      </div>

      {widget.milestones.length > 0 && (
        <div className="border-t border-white/10 pt-2 space-y-1">
          <p className="text-[10px] font-semibold text-white/70">Jalons de valorisation</p>
          {widget.milestones.slice(-3).map((m) => (
            <div key={m.dateLabel} className="flex items-center justify-between text-[10px] gap-2">
              <span className="text-white/75 truncate">{m.dateLabel} · {m.stage}</span>
              <span className="font-mono font-bold shrink-0">{m.valuationBillionsUsd.toLocaleString('fr-FR')} Md$</span>
            </div>
          ))}
        </div>
      )}

      {widget.secFilings.length > 0 && (
        <div className="border-t border-white/10 pt-2 space-y-1">
          <p className="text-[10px] font-semibold text-white/70">Dépôts SEC EDGAR</p>
          {widget.secFilings.slice(0, 2).map((f) => (
            <a
              key={f.id}
              href={f.filingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between text-[10px] text-emerald-300 hover:underline gap-2"
            >
              <span className="truncate">Form {f.formType} · {f.description}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={onOpenMarketsPage}
        className="w-full py-1.5 px-2 bg-white text-[#111111] text-[11px] font-semibold rounded hover:bg-white/90 transition-colors"
      >
        Ouvrir les graphiques &amp; le simulateur
      </button>
    </div>
  );
}

export function AiDrawer() {
  const {
    language,
    user,
    accessToken,
    showToast,
    t,
    isChatOpen,
    setChatOpen,
    chatVehicleRequest,
    clearChatVehicleRequest,
    chatAccessoryRequest,
    clearChatAccessoryRequest,
    liveMarkets,
    siteSettings,
  } = usePlatform();
  const location = useLocation();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'automotive' | 'financial'>(() =>
    location.pathname.startsWith('/investissement') ? 'financial' : 'automotive',
  );
  const [activeVehicleSlug, setActiveVehicleSlug] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(SESSION_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [handlerMode, setHandlerMode] = useState<ChatHandlerMode>('ai');
  const [sessionStatus, setSessionStatus] = useState<ChatSessionStatus>('ai_active');
  const [messages, setMessages] = useState<UiChatMessage[]>([DEFAULT_WELCOME_MESSAGES.automotive]);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const lastHandledReqIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (location.pathname.startsWith('/investissement')) {
      setMode('financial');
    }
  }, [location.pathname]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, isChatOpen]);

  const mapDbMessages = useCallback((rows: ChatMessageRecord[]): UiChatMessage[] => {
    return rows.map((r) => {
      let widget: ChatActionWidget | null = r.action_widget ?? null;
      if (!widget && r.meta_note && r.meta_note.startsWith('WIDGET:')) {
        try {
          widget = JSON.parse(r.meta_note.slice(7)) as ChatActionWidget;
        } catch {
          // ignore
        }
      }
      return {
        id: r.id,
        senderType: r.sender_type,
        senderName:
          r.sender_name ||
          (r.sender_type === 'user'
            ? 'Vous'
            : r.sender_type === 'admin'
              ? 'Conseiller VoltAxis'
              : `${DEFAULT_CONCIERGE_AGENT.name} · VoltAxis`),
        text: r.content,
        meta: r.meta_note && !r.meta_note.startsWith('WIDGET:') ? r.meta_note : undefined,
        suggestions: Array.isArray(r.suggestions) ? r.suggestions : [],
        actionWidget: widget,
      };
    });
  }, []);

  // Load persisted session transcript on open (unless waiting on fresh vehicle trigger)
  useEffect(() => {
    if (!isChatOpen || !sessionId || chatVehicleRequest || chatAccessoryRequest) return;
    let cancelled = false;
    fetch(`/api/v1/chat/sessions/${sessionId}`)
      .then(async (res) => {
        if (!res.ok) {
          if (res.status === 404) {
            try {
              window.localStorage.removeItem(SESSION_STORAGE_KEY);
            } catch {
              // ignore
            }
            if (!cancelled) setSessionId(null);
          }
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (cancelled || !data?.session) return;
        setHandlerMode(data.session.handler_mode);
        setSessionStatus(data.session.status);
        if (Array.isArray(data.messages) && data.messages.length > 0) {
          setMessages(mapDbMessages(data.messages));
        }
      })
      .catch(() => {
        // Silent network tolerance
      });
    return () => {
      cancelled = true;
    };
  }, [isChatOpen, sessionId, chatVehicleRequest, mapDbMessages]);

  // Real-time WebSocket subscription for human takeover, admin replies, and concierge handback
  useEffect(() => {
    if (!sessionId) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/chat`;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByUser = false;

    const connect = () => {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        ws?.send(
          JSON.stringify({
            type: 'subscribe',
            role: 'visitor',
            sessionId,
          }),
        );
      };
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(String(evt.data)) as {
            type?: string;
            session?: {
              handler_mode?: ChatHandlerMode;
              status?: ChatSessionStatus;
            };
            message?: ChatMessageRecord;
          };
          if (data.session) {
            if (data.session.handler_mode) setHandlerMode(data.session.handler_mode);
            if (data.session.status) setSessionStatus(data.session.status);
          }
          if (data.message && data.message.sender_type !== 'user') {
            const incoming = mapDbMessages([data.message])[0];
            setMessages((prev) => {
              if (prev.some((m) => m.id === incoming.id)) return prev;
              return [...prev, incoming];
            });
          }
        } catch {
          // ignore malformed WS frames
        }
      };
      ws.onclose = () => {
        if (!closedByUser) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    };

    connect();
    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [sessionId, mapDbMessages]);

  const sendMessageText = useCallback(
    async (
      textToSend: string,
      opts?: { vehicleSlugOverride?: string | null; silentUserBubble?: boolean; dossierNumber?: string | null },
    ) => {
      const trimmed = textToSend.trim();
      if (!trimmed || loading) return;

      const isSilentInit = Boolean(opts?.silentUserBubble);
      const effectiveVehicleSlug =
        opts?.vehicleSlugOverride !== undefined ? opts.vehicleSlugOverride : activeVehicleSlug;

      if (!isSilentInit) {
        if (PRIVATE_KEY_HEX_RX.test(trimmed) || SEED_PHRASE_WORDS_RX.test(trimmed)) {
          setMessages((prev) => [
            ...prev,
            {
              id: `warn-${Date.now()}`,
              senderType: 'system',
              senderName: 'Sécurité VoltAxis',
              text: 'ALERTE SÉCURITÉ : Ne communiquez jamais votre clé privée ou votre phrase secrète (seed phrase) sur un chat ! VoltAxis ne vous demandera JAMAIS votre clé secrète.',
              actionWidget: {
                type: 'security_alert',
                alertType: 'private_key',
                title: 'Protection de vos clés privées',
                message: 'Vos fonds sont sous votre garde exclusive sur votre portefeuille MetaMask.',
              },
            },
          ]);
          setInput('');
          return;
        }

        const tempId = `local-user-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          {
            id: tempId,
            senderType: 'user',
            senderName: 'Vous',
            text: trimmed,
          },
        ]);
        setInput('');
      }

      setLoading(true);

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

        const res = await fetch('/api/v1/ai/chat', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            sessionId,
            message: trimmed,
            assistantMode: mode,
            currentPage: location.pathname,
            siteLanguage: language,
            visitorName: user?.profile?.full_name || user?.email?.split('@')[0],
            visitorEmail: user?.email ?? null,
            vehicleSlug: effectiveVehicleSlug,
            selectedDossierNumber: opts?.dossierNumber ?? null,
          }),
        });
        const data = await res.json();

        if (data.sessionId && data.sessionId !== sessionId) {
          setSessionId(data.sessionId);
          try {
            window.localStorage.setItem(SESSION_STORAGE_KEY, data.sessionId);
          } catch {
            // ignore
          }
        }

        if (data.handlerMode) setHandlerMode(data.handlerMode);
        if (data.status) setSessionStatus(data.status);

        if (!res.ok) {
          setMessages((prev) => [
            ...prev,
            {
              id: `err-${Date.now()}`,
              senderType: 'system',
              senderName: 'Assistance VoltAxis',
              text: data.error || 'Le service est momentanément indisponible.',
            },
          ]);
        } else if (data.handlerMode === 'human' && !isSilentInit) {
          if (data.systemNotice) {
            setMessages((prev) => [
              ...prev,
              {
                id: `ack-${Date.now()}`,
                senderType: 'system',
                senderName: 'Relais en direct',
                text: data.systemNotice,
              },
            ]);
          }
        } else if (data.reply) {
          const agentLabel = data.agentName
            ? `${data.agentName} · VoltAxis`
            : 'Conciergerie VoltAxis';
          setMessages((prev) => [
            ...prev,
            {
              id: `concierge-${Date.now()}`,
              senderType: data.blockedNotified ? 'system' : 'ai',
              senderName: data.blockedNotified ? 'Alerte Relais VoltAxis' : agentLabel,
              text: data.reply,
              meta: data.agentRoleTitle
                ? `${data.agentRoleTitle} · Langue ${String(data.detectedLanguage || language).toUpperCase()}`
                : data.detectedLanguage
                  ? `Langue détectée : ${String(data.detectedLanguage).toUpperCase()}`
                  : undefined,
              suggestions: Array.isArray(data.anticipatorySuggestions)
                ? data.anticipatorySuggestions
                : [],
              recommendedPath: typeof data.recommendedPath === 'string' ? data.recommendedPath : '',
              actionWidget: data.actionWidget ?? null,
            },
          ]);
        }
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `net-err-${Date.now()}`,
            senderType: 'system',
            senderName: 'Assistance VoltAxis',
            text: 'Impossible d’établir la communication pour le moment. Cliquez sur « Conseiller » pour échanger avec notre équipe.',
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [accessToken, activeVehicleSlug, language, loading, location.pathname, mode, sessionId, user],
  );

  // Automatic specialist agent launch when clicking a vehicle card's Chat button
  useEffect(() => {
    if (!chatVehicleRequest) return;
    if (lastHandledReqIdRef.current === chatVehicleRequest.requestId) return;
    lastHandledReqIdRef.current = chatVehicleRequest.requestId;

    const v: VehicleModel = chatVehicleRequest.vehicle;
    setActiveVehicleSlug(v.slug);
    setMode('automotive');
    clearChatVehicleRequest();

    void sendMessageText('__VEHICLE_AGENT_INIT__', {
      vehicleSlugOverride: v.slug,
      silentUserBubble: true,
    });
  }, [chatVehicleRequest, clearChatVehicleRequest, sendMessageText]);

  // Automatic specialist agent launch when clicking a Charging / Energy card's Chat button
  useEffect(() => {
    if (!chatAccessoryRequest) return;
    if (lastHandledReqIdRef.current === chatAccessoryRequest.requestId) return;
    lastHandledReqIdRef.current = chatAccessoryRequest.requestId;

    const acc = chatAccessoryRequest.accessory;
    setActiveVehicleSlug(acc.id);
    setMode('automotive');
    clearChatAccessoryRequest();

    void sendMessageText(`__ACCESSORY_AGENT_INIT__:${acc.id}`, {
      vehicleSlugOverride: acc.id,
      silentUserBubble: true,
    });
  }, [chatAccessoryRequest, clearChatAccessoryRequest, sendMessageText]);

  async function handleEscalateToHuman() {
    if (escalating) return;
    setEscalating(true);
    try {
      if (!sessionId) {
        await sendMessageText('Je souhaite parler à un conseiller dédié VoltAxis.');
        return;
      }
      const res = await fetch(`/api/v1/chat/sessions/${sessionId}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: `Demande directe utilisateur${activeVehicleSlug ? ` (${activeVehicleSlug})` : ''}`,
          language,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setSessionStatus('escalated');
        if (data.systemMessage) {
          const mapped = mapDbMessages([data.systemMessage])[0];
          setMessages((prev) => (prev.some((m) => m.id === mapped.id) ? prev : [...prev, mapped]));
        }
        showToast('Un conseiller VoltAxis a été alerté et peut prendre le relais en direct.');
      }
    } finally {
      setEscalating(false);
    }
  }

  function handleModeSwitch(nextMode: 'automotive' | 'financial') {
    setMode(nextMode);
    if (!sessionId && messages.length <= 1) {
      setMessages([DEFAULT_WELCOME_MESSAGES[nextMode]]);
    }
  }

  function renderActionWidget(widget: ChatActionWidget) {
    if (widget.type === 'vehicle_context') {
      return (
        <div className="mt-2.5 border border-black/15 rounded-md overflow-hidden bg-white text-[#111111]">
          <div className="aspect-[16/9] bg-[#F4F4F4] overflow-hidden relative">
            <VehicleImage src={widget.imageUrl} alt={widget.modelName} className="w-full h-full object-cover" />
            <div className="absolute bottom-2 left-2 bg-black/80 text-white px-2 py-0.5 rounded text-[10px] font-medium">
              {widget.generation} · {widget.year}
            </div>
          </div>
          <div className="p-2.5 space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-display text-sm font-bold text-[#111111]">{widget.modelName}</p>
              <p className="font-mono text-xs font-bold text-[#E82127] tabular-nums">
                {widget.minPriceEur > 0 ? `Dès ${widget.minPriceEur.toLocaleString('fr-FR')} €` : 'Sur demande'}
              </p>
            </div>
            <p className="text-[11px] text-[#8A8A8A]">
              {widget.maxRangeKm} km WLTP · 0-100 en {widget.zeroToHundred} s · {widget.deliveryEstimate}
            </p>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => void sendMessageText(`Simuler MY TESLA PLAN sur ${widget.modelName}`)}
                className="py-1.5 px-2 bg-[#111111] text-white text-[11px] font-semibold rounded hover:bg-[#1C1C1C] inline-flex items-center justify-center gap-1"
              >
                <Calculator className="w-3 h-3" />
                <span>Simuler Plan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  navigate(`/configurateur?model=${widget.modelId}`);
                  setChatOpen(false);
                }}
                className="py-1.5 px-2 border border-black/20 text-[#111111] text-[11px] font-semibold rounded hover:bg-[#F4F4F4] inline-flex items-center justify-center gap-1"
              >
                <span>Configurer</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (widget.type === 'plan_simulator') {
      return (
        <InChatPlanSimulator
          widget={widget}
          onStartAcquisition={(priceEur) => {
            navigate(`/acquisition?priceCents=${priceEur * 100}`);
            setChatOpen(false);
          }}
        />
      );
    }

    if (widget.type === 'market_flash') {
      return (
        <InChatLiveMarketCard
          widget={widget}
          onOpenMarketsPage={() => {
            navigate(widget.targetUrl);
            setChatOpen(false);
          }}
        />
      );
    }

    if (widget.type === 'share_converter') {
      return (
        <InChatShareConverter
          widget={widget}
          onOpenMarketsPage={() => {
            navigate(widget.targetUrl);
            setChatOpen(false);
          }}
        />
      );
    }

    if (widget.type === 'valuation_deep_dive') {
      return (
        <ValuationDeepDiveCard
          widget={widget}
          onOpenMarketsPage={() => {
            navigate(widget.targetUrl);
            setChatOpen(false);
          }}
        />
      );
    }

    if (widget.type === 'dossier_switcher') {
      return (
        <div className="mt-2.5 p-2.5 bg-white border border-black/15 rounded-md space-y-2 text-[#111111]">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#8A8A8A]">
            <FolderKanban className="w-3.5 h-3.5 text-[#E82127]" />
            <span>Vos dossiers cloisonnés</span>
          </div>
          {widget.plans.map((p) => (
            <button
              key={p.planNumber}
              type="button"
              onClick={() =>
                void sendMessageText(`Détails de mon échéancier #${p.planNumber}`, {
                  dossierNumber: p.planNumber,
                })
              }
              className="w-full text-left p-2 rounded border border-black/10 hover:border-[#111111] bg-[#F4F4F4]/60 transition-colors space-y-0.5"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span>#{p.planNumber} · {p.vehicleLabel}</span>
                <span className="text-[#E82127] font-mono">
                  Reste {p.remainingEur.toLocaleString('fr-FR')} €
                </span>
              </div>
              {p.nextAmountEur && (
                <p className="text-[10px] text-[#8A8A8A]">
                  Prochaine échéance : {p.nextAmountEur} € (~{p.nextAmountEth} ETH) · Cliquer pour payer
                </p>
              )}
            </button>
          ))}
          {widget.orders.map((o) => (
            <button
              key={o.orderNumber}
              type="button"
              onClick={() =>
                void sendMessageText(`Suivi du dossier #${o.orderNumber}`, {
                  dossierNumber: o.orderNumber,
                })
              }
              className="w-full text-left p-2 rounded border border-black/10 hover:border-[#111111] bg-[#F4F4F4]/60 transition-colors flex items-center justify-between text-[11px]"
            >
              <span className="font-semibold">#{o.orderNumber} · {o.vehicleLabel}</span>
              <span className="font-mono text-[#8A8A8A]">Étape {o.currentStep}/15</span>
            </button>
          ))}
        </div>
      );
    }

    if (widget.type === 'order_track') {
      const pct = Math.min(100, Math.max(7, Math.round((widget.currentStep / widget.totalSteps) * 100)));
      return (
        <div className="mt-2.5 p-2.5 bg-white border border-black/15 rounded-md space-y-2 text-[#111111]">
          <div className="flex items-center justify-between text-[10px] font-semibold text-[#8A8A8A] uppercase tracking-wide">
            <span className="inline-flex items-center gap-1 text-[#111111]">
              <Car className="w-3 h-3 text-[#E82127]" />
              {widget.vehicleLabel}
            </span>
            <span>Dossier #{widget.orderNumber}</span>
          </div>
          <div>
            <div className="flex items-center justify-between text-[11px] font-medium mb-1">
              <span>Étape {widget.currentStep} / {widget.totalSteps}</span>
              <span className="text-[#8A8A8A]">{pct}%</span>
            </div>
            <div className="h-1.5 w-full bg-black/10 rounded-full overflow-hidden">
              <div className="h-full bg-[#E82127] rounded-full transition-all" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1 text-[11px] font-semibold text-[#111111]">{widget.stepLabel}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              navigate(widget.targetUrl);
              setChatOpen(false);
            }}
            className="w-full mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#111111] text-white text-[11px] font-semibold rounded hover:bg-[#1C1C1C] transition-colors"
          >
            <span>Voir le suivi complet (15 étapes)</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      );
    }

    if (widget.type === 'installment_pay') {
      return (
        <div className="mt-2.5 p-2.5 bg-white border border-[#E82127]/30 rounded-md space-y-2 text-[#111111]">
          <div className="flex items-center justify-between text-[10px] font-semibold text-[#8A8A8A]">
            <span className="inline-flex items-center gap-1 text-[#E82127]">
              <CreditCard className="w-3 h-3" />
              Échéance N°{widget.installmentNumber}
            </span>
            <span>#{widget.planNumber}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-bold text-[#111111]">
              {widget.amountEur.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}
            </span>
            <span className="text-[11px] font-mono text-[#8A8A8A]">~{widget.amountEth} ETH</span>
          </div>
          <p className="text-[10px] text-[#8A8A8A]">
            Date limite : {new Date(widget.dueDate).toLocaleDateString('fr-FR')} (Délai de grâce 7j)
          </p>
          <button
            type="button"
            onClick={() => {
              navigate(widget.targetUrl);
              setChatOpen(false);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#E82127] text-white text-[11px] font-semibold rounded hover:bg-[#C81B20] transition-colors shadow-sm"
          >
            <span>Régler par MetaMask ({widget.amountEth} ETH)</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      );
    }

    if (widget.type === 'config_resume') {
      return (
        <div className="mt-2.5 p-2.5 bg-white border border-black/15 rounded-md space-y-1.5 text-[#111111]">
          <p className="text-[10px] font-semibold uppercase text-[#8A8A8A]">Configuration enregistrée</p>
          <p className="text-xs font-bold text-[#111111]">{widget.modelName}</p>
          <p className="text-[11px] text-[#8A8A8A]">
            Devis estimé : {widget.totalPriceEur.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} TTC
          </p>
          <button
            type="button"
            onClick={() => {
              navigate(widget.targetUrl);
              setChatOpen(false);
            }}
            className="w-full mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#111111] text-white text-[11px] font-semibold rounded hover:bg-[#1C1C1C] transition-colors"
          >
            <span>Reprendre dans le configurateur</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      );
    }

    if (widget.type === 'whatsapp_advisor') {
      const cleanPhone = widget.phoneNumber.replace(/[^0-9]/g, '');
      const textParam = encodeURIComponent(
        widget.prefilledMessage || siteSettings.whatsappPrefill,
      );
      const waUrl = `https://wa.me/${cleanPhone}?text=${textParam}`;
      return (
        <div className="mt-2.5 p-2.5 bg-emerald-50 border border-emerald-300 rounded-md text-[#111111] space-y-1.5">
          <p className="text-[11px] font-medium text-emerald-950">Conseiller dédié VoltAxis</p>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 w-full px-3 py-1.5 bg-emerald-600 text-white text-[11px] font-semibold rounded hover:bg-emerald-700 transition-colors"
          >
            <span>{widget.label}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      );
    }

    if (widget.type === 'admin_console') {
      return (
        <div className="mt-2.5 p-2.5 bg-white border border-[#E82127]/40 rounded-md space-y-2 text-[#111111]">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#E82127]">Indicateurs d’exploitation</p>
          <div className="grid grid-cols-3 gap-1 text-center">
            <div className="p-1 bg-[#F4F4F4] rounded">
              <p className="text-xs font-bold text-[#111111]">{widget.pendingOrdersCount}</p>
              <p className="text-[9px] text-[#8A8A8A]">Commandes</p>
            </div>
            <div className="p-1 bg-[#F4F4F4] rounded">
              <p className="text-xs font-bold text-[#111111]">{widget.pendingPaymentsCount}</p>
              <p className="text-[9px] text-[#8A8A8A]">Paiements</p>
            </div>
            <div className="p-1 bg-[#F4F4F4] rounded">
              <p className="text-xs font-bold text-[#111111]">{widget.escalatedChatsCount}</p>
              <p className="text-[9px] text-[#8A8A8A]">Alertes</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              navigate(widget.targetUrl);
              setChatOpen(false);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#111111] text-white text-[11px] font-semibold rounded hover:bg-[#1C1C1C] transition-colors"
          >
            <span>Accéder à la Console de Gestion</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      );
    }

    if (widget.type === 'security_alert') {
      return (
        <div className="mt-2.5 p-2.5 bg-amber-50 border border-amber-300 rounded-md text-amber-950 space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-[11px] text-amber-900">
            <Shield className="w-3.5 h-3.5 text-amber-600" />
            <span>{widget.title}</span>
          </div>
          <p className="text-[11px] leading-relaxed text-amber-900/90">{widget.message}</p>
        </div>
      );
    }

    if (widget.type === 'link') {
      return (
        <div className="mt-2.5 p-2 bg-white border border-black/15 rounded-md space-y-1">
          {widget.description && <p className="text-[10px] text-[#8A8A8A]">{widget.description}</p>}
          <button
            type="button"
            onClick={() => {
              navigate(widget.path);
              setChatOpen(false);
            }}
            className="w-full inline-flex items-center justify-between px-3 py-1.5 bg-[#111111] text-white text-[11px] font-semibold rounded hover:bg-[#1C1C1C] transition-colors"
          >
            <span>{widget.label}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      );
    }

    return null;
  }

  const isStaff = Boolean(
    user && user.roles.some((r) => ['super_admin', 'admin', 'tech_admin', 'support_manager'].includes(r)),
  );
  const currentAgent = getAgentForVehicle(activeVehicleSlug);

  return (
    <>
      {!isChatOpen && (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          aria-label={t('ai.trigger')}
          title={t('ai.trigger')}
          className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 inline-flex items-center justify-center gap-2 w-11 h-11 sm:w-auto sm:h-auto p-0 sm:px-4 sm:py-3 bg-[#111111]/92 sm:bg-[#111111] backdrop-blur-sm text-white text-xs font-semibold rounded-full sm:rounded-md border border-white/15 sm:border-transparent shadow-lg hover:bg-[#1C1C1C] transition-all whitespace-nowrap"
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">{t('ai.trigger')}</span>
          <span
            aria-hidden="true"
            className="sm:hidden absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#111111]"
          />
        </button>
      )}

      {isChatOpen && (
        <div className="fixed bottom-3 right-3 left-3 sm:left-auto sm:bottom-6 sm:right-6 z-50 sm:w-[94vw] max-w-md bg-white border border-black/15 rounded-lg shadow-2xl flex flex-col overflow-hidden h-[80vh] max-h-[620px]">
          {/* Header with Dynamic Specialist Agent Persona */}
          <div className="bg-[#111111] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <p className="font-display text-sm font-semibold truncate">
                  {activeVehicleSlug ? currentAgent.name : t('ai.title')}
                </p>
              </div>
              <p className="text-[11px] text-white/70 truncate">
                {handlerMode === 'human'
                  ? 'Conseiller VoltAxis en direct'
                  : sessionStatus === 'blocked' || sessionStatus === 'escalated'
                    ? 'Conseiller alerté · En attente de mise en relation'
                    : activeVehicleSlug
                      ? `${currentAgent.roleTitle}`
                      : 'Conciergerie Commerciale, Marketing & Finance'}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {handlerMode !== 'human' && (
                <button
                  type="button"
                  onClick={() => void handleEscalateToHuman()}
                  disabled={escalating}
                  title="Demander un conseiller humain"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white/15 hover:bg-white/25 rounded transition-colors whitespace-nowrap"
                >
                  <Headset className="w-3.5 h-3.5" />
                  <span>{escalating ? 'Alerte...' : 'Conseiller'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="Fermer la conciergerie"
                className="p-1 hover:bg-white/10 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Connection, Role & Active Vehicle Context Strip */}
          <div className="bg-[#1C1C1C] text-white px-3 py-1.5 flex items-center justify-between text-[11px] border-t border-white/10">
            {user ? (
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="font-medium truncate">
                  {isStaff
                    ? `Opérateur VoltAxis (${user.roles[0]})`
                    : `Dossiers isolés : ${user.profile?.full_name || user.email?.split('@')[0]}`}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0 text-white/80">
                <UserX className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Visiteur Invité</span>
              </div>
            )}

            <div className="flex items-center gap-2 shrink-0">
              {activeVehicleSlug && (
                <button
                  type="button"
                  onClick={() => setActiveVehicleSlug(null)}
                  className="text-[10px] text-white/65 hover:text-white underline"
                >
                  Réinit. véhicule
                </button>
              )}
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    navigate(isStaff ? '/admin' : '/compte');
                    setChatOpen(false);
                  }}
                  className="text-[10px] font-semibold text-white/90 hover:text-white underline hover:no-underline"
                >
                  {isStaff ? 'Console Staff' : 'Mon Compte'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    navigate('/connexion');
                    setChatOpen(false);
                  }}
                  className="text-[10px] font-semibold text-amber-300 hover:underline"
                >
                  Se connecter
                </button>
              )}
            </div>
          </div>

          {/* Sub-modes with Live Animated Market Curve & Pulse on Investissement/Marchés tab */}
          <div className="grid grid-cols-2 border-b border-black/10 bg-[#F4F4F4] p-1 gap-1">
            <button
              type="button"
              onClick={() => handleModeSwitch('automotive')}
              className={`py-1.5 px-2 text-xs font-medium rounded whitespace-nowrap transition-colors ${
                mode === 'automotive' ? 'bg-white text-[#111111] shadow-sm' : 'text-[#8A8A8A]'
              }`}
            >
              {t('ai.auto_tab')}
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('financial')}
              className={`py-1.5 px-2 text-xs font-medium rounded whitespace-nowrap transition-colors inline-flex items-center justify-center gap-1.5 ${
                mode === 'financial' ? 'bg-white text-[#111111] shadow-sm' : 'text-[#8A8A8A]'
              }`}
            >
              <span>{t('ai.fin_tab')}</span>
              <AnimatedTrendSparkline
                points={liveMarkets.tslaPoints}
                isPositive={liveMarkets.tslaLiveChangePct >= 0}
                width={26}
                height={11}
                showLeadDot={false}
              />
              <LivePulseDot isPositive={liveMarkets.tslaLiveChangePct >= 0} size="sm" />
            </button>
          </div>

          {/* Synchronized Live Mini-Tape Strip inside Chat when Financial mode is active */}
          {mode === 'financial' && (
            <div className="bg-[#0E0E0E] text-white px-3 py-1.5 border-b border-black/15 flex items-center justify-between gap-2 text-[10px]">
              <button
                type="button"
                onClick={() => {
                  navigate('/investissement');
                  setChatOpen(false);
                }}
                className="inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity truncate"
              >
                <LivePulseDot isPositive={liveMarkets.tslaLiveChangePct >= 0} size="sm" />
                <span className="font-semibold text-white/75">TSLA</span>
                <span className="font-mono font-bold tabular-nums">${liveMarkets.tslaLivePrice.toFixed(2)}</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    liveMarkets.tslaLiveChangePct >= 0 ? 'text-emerald-400' : 'text-[#FF5A5F]'
                  }`}
                >
                  {liveMarkets.tslaLiveChangePct >= 0 ? '+' : ''}
                  {liveMarkets.tslaLiveChangePct.toFixed(2)}%
                </span>
                <AnimatedTrendSparkline
                  points={liveMarkets.tslaPoints}
                  isPositive={liveMarkets.tslaLiveChangePct >= 0}
                  width={34}
                  height={12}
                  showLeadDot
                />
              </button>
              <span className="text-white/20">|</span>
              <button
                type="button"
                onClick={() => {
                  navigate('/investissement');
                  setChatOpen(false);
                }}
                className="inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity shrink-0"
              >
                <span className="font-semibold text-white/75">SPCX</span>
                <span className="font-mono font-bold tabular-nums">${liveMarkets.spcxLivePrice.toFixed(2)}</span>
                <AnimatedTrendSparkline
                  points={liveMarkets.spcxPoints}
                  isPositive={liveMarkets.spcxTrendPct >= 0}
                  width={26}
                  height={12}
                  showLeadDot={false}
                />
              </button>
            </div>
          )}

          {/* Conversation stream */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs leading-relaxed">
            {messages.map((m, i) => (
              <div key={m.id || i} className="space-y-2">
                <div
                  className={`p-3 rounded-md ${
                    m.senderType === 'user'
                      ? 'bg-[#111111] text-white ml-8'
                      : m.senderType === 'admin'
                        ? 'bg-[#111111]/5 border border-[#E82127]/30 text-[#111111] mr-4'
                        : m.senderType === 'system'
                          ? 'bg-[#F4F4F4] border border-black/15 text-[#111111] mr-2'
                          : 'bg-[#F4F4F4] text-[#111111] mr-4'
                  }`}
                >
                  <p className="text-[10px] font-semibold opacity-70 mb-1">{m.senderName}</p>
                  <p className="whitespace-pre-wrap">{m.text}</p>
                  {m.meta && <p className="mt-1.5 text-[10px] text-[#8A8A8A]">{m.meta}</p>}

                  {/* Render Rich Action Widget */}
                  {m.actionWidget && renderActionWidget(m.actionWidget)}

                  {m.recommendedPath && m.recommendedPath.startsWith('/') && !m.actionWidget && (
                    <button
                      type="button"
                      onClick={() => {
                        navigate(m.recommendedPath!);
                        setChatOpen(false);
                      }}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#E82127] hover:underline"
                    >
                      <span>Ouvrir {m.recommendedPath}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Contextual Anticipatory Suggestions */}
                {i === messages.length - 1 &&
                  m.suggestions &&
                  m.suggestions.length > 0 &&
                  handlerMode === 'ai' && (
                    <div className="flex flex-col gap-1.5 mr-4">
                      <p className="text-[10px] font-medium text-[#8A8A8A] inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-[#E82127]" />
                        <span>Stratégie & anticipation</span>
                      </p>
                      {m.suggestions.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          disabled={loading}
                          onClick={() => void sendMessageText(sug)}
                          className="text-left px-3 py-1.5 text-[11px] bg-white border border-black/15 rounded-md hover:border-[#111111] transition-colors"
                        >
                          {sug}
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            ))}
            {loading && <p className="text-xs text-[#8A8A8A]">Analyse commerciale & financière en cours...</p>}
            <div ref={scrollEndRef} />
          </div>

          {/* Input Footer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessageText(input);
            }}
            className="p-3 border-t border-black/10 flex items-center gap-2 bg-white"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                handlerMode === 'human'
                  ? 'Écrivez en direct au conseiller...'
                  : activeVehicleSlug
                    ? `Question à ${currentAgent.name} sur ce modèle...`
                    : mode === 'automotive'
                      ? 'Véhicule, simulation MY TESLA PLAN, suivi dossier...'
                      : 'TSLA, SpaceX, Starlink, valorisation... (toute langue)'
              }
              className="flex-1 px-3 py-2 text-xs border border-black/15 rounded-md focus:outline-none focus:border-[#111111]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Envoyer"
              className="p-2 bg-[#111111] text-white rounded-md hover:bg-[#1C1C1C] disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
