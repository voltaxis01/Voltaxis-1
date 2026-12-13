import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Compass,
  Globe2,
  Mail,
  MessageCircle,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { MarketAssetSnapshot } from '../../shared/types';
import { usePlatform } from '../context/PlatformContext';
import { AnimatedTrendSparkline, LivePulseDot } from '../components/LiveMarketVisuals';

type TimeRange = '1D' | '1W' | '1M' | '3M' | '6M' | '1Y' | '5Y';
type ChartViewMode = 'single' | 'compare';
type SimHorizon = '1M' | '6M' | '1Y' | '5Y';
type SimAllocation = 'TSLA' | 'SPCX' | 'MIX';
type RegionGuide = 'FR' | 'EU' | 'INTL';

interface PriceAlertItem {
  id: string;
  symbol: 'TSLA' | 'SPCX';
  direction: 'below' | 'above';
  targetPriceUsd: number;
  createdAt: string;
}

const ALERTS_STORAGE_KEY = 'va_market_price_alerts_v1';
const EUR_TO_USD = 1.08;

const MARKET_CATALYSTS = [
  {
    id: 'tsla-energy',
    symbol: 'TSLA' as const,
    period: 'Décembre 2026',
    title: 'Montée en puissance Megapack & stockage réseau',
    impact: 'Marge opérationnelle Énergie à plus haut historique, amortissant la saisonnalité auto.',
  },
  {
    id: 'tsla-fsd',
    symbol: 'TSLA' as const,
    period: 'T4 2026',
    title: 'Déploiement FSD supervisé & feuille de route Robotaxi',
    impact: 'Revenus logiciels récurrents et valorisation technologique IA embarquée.',
  },
  {
    id: 'spcx-ipo',
    symbol: 'SPCX' as const,
    period: 'Post-IPO 2026',
    title: 'Expiration de la fenêtre lock-up post-introduction NASDAQ',
    impact: 'Volatilité technique autour des 135–138 $ avec flux institutionnels soutenus.',
  },
  {
    id: 'spcx-starlink',
    symbol: 'SPCX' as const,
    period: 'Starlink & xAI',
    title: 'Expansion Starlink Global & infrastructure IA orbitale',
    impact: 'Cash-flows récurrents télécoms combinés au rythme de lancements Falcon 9 / Starship.',
  },
];

const REGION_GUIDES: Record<
  RegionGuide,
  {
    label: string;
    title: string;
    accountType: string;
    points: string[];
  }
> = {
  FR: {
    label: 'France',
    title: 'Accès depuis la France (CTO & Fractions d’actions)',
    accountType: 'Compte-Titres Ordinaire (CTO)',
    points: [
      'TSLA et SPCX étant cotés sur le NASDAQ (États-Unis), ils ne sont pas éligibles au PEA classique.',
      'Un Compte-Titres Ordinaire (CTO) permet d’acheter des actions entières ou des fractions dès quelques dizaines d’euros.',
      'Vérifiez la conversion EUR/USD transparente et la fiscalité applicable (PFU ou barème selon situation).',
    ],
  },
  EU: {
    label: 'Europe (UE)',
    title: 'Accès Zone Euro & SEPA (Courtiers régulés UE)',
    accountType: 'Compte multi-devises SEPA',
    points: [
      'Alimentation instantanée par virement SEPA sans frais cachés avant conversion USD.',
      'Accès direct aux carnets NASDAQ (TSLA & SPCX) pendant les horaires américains (15h30–22h00 CET).',
      'Ordres à cours limité recommandés lors des phases d’ouverture ou de forte volatilité.',
    ],
  },
  INTL: {
    label: 'International',
    title: 'Accès International (Courtiers USD multi-marchés)',
    accountType: 'Courtier international régulé',
    points: [
      'Exécution directe en dollars américains (USD) sur les valeurs technologiques et aérospatiales.',
      'Gestion des déclarations fiscales transfrontalières (formulaire W-8BEN pour les dividendes US).',
      'Notre équipe vous oriente vers des plateformes reconnues selon votre pays de résidence.',
    ],
  },
};

export function InvestmentPage() {
  const { siteSettings, showToast, t, setChatOpen, liveMarkets } = usePlatform();
  const [assets, setAssets] = useState<MarketAssetSnapshot[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState<'TSLA' | 'SPCX'>('TSLA');
  const [chartView, setChartView] = useState<ChartViewMode>('single');
  const [range, setRange] = useState<TimeRange>('1M');
  const [feedMode, setFeedMode] = useState<string>('reference_delayed');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Interactive "What-If" Investment Simulator
  const [simAmountEur, setSimAmountEur] = useState<number>(2500);
  const [simAllocation, setSimAllocation] = useState<SimAllocation>('TSLA');
  const [simHorizon, setSimHorizon] = useState<SimHorizon>('1Y');

  // Price Target Alerts
  const [alerts, setAlerts] = useState<PriceAlertItem[]>(() => {
    try {
      const raw = window.localStorage.getItem(ALERTS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as PriceAlertItem[]) : [];
    } catch {
      return [];
    }
  });
  const [alertSymbol, setAlertSymbol] = useState<'TSLA' | 'SPCX'>('TSLA');
  const [alertDirection, setAlertDirection] = useState<'below' | 'above'>('below');
  const [alertPriceInput, setAlertPriceInput] = useState<string>('345');

  // Region guide tabs
  const [regionTab, setRegionTab] = useState<RegionGuide>('FR');

  // Sticky bottom conversion bar visibility
  const [showStickyBar, setShowStickyBar] = useState(false);

  // Direct inquiry form state
  const inquirySectionRef = useRef<HTMLElement | null>(null);
  const simulatorSectionRef = useRef<HTMLElement | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneWhatsapp, setPhoneWhatsapp] = useState('');
  const [assetInterest, setAssetInterest] = useState('TSLA & SPCX');
  const [preferredChannel, setPreferredChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [inquirySent, setInquirySent] = useState(false);
  const [inquiryError, setInquiryError] = useState<string | null>(null);

  async function loadMarkets(isManualRefresh = false) {
    if (isManualRefresh) setRefreshing(true);
    try {
      const res = await fetch('/api/v1/market/assets');
      const data = await res.json();
      setAssets(data.assets ?? []);
      setFeedMode(data.feedMode ?? 'reference_delayed');
      setWarnings(data.mandatoryRiskWarnings ?? []);
      if (isManualRefresh) {
        showToast('Cours et indicateurs TSLA & SpaceX actualisés.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadMarkets();
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setShowStickyBar(window.scrollY > 440);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(alerts));
    } catch {
      // ignore storage errors
    }
  }, [alerts]);

  // Synchronize live prices into asset cards & intraday series
  const liveAssets = useMemo(() => {
    return assets.map((asset) => {
      if (asset.symbol === 'TSLA') {
        const livePrice = liveMarkets.tslaLivePrice || asset.priceUsd;
        const changeUsd = Number((livePrice - asset.previousCloseUsd).toFixed(2));
        const changePct =
          asset.previousCloseUsd > 0
            ? Number(((changeUsd / asset.previousCloseUsd) * 100).toFixed(2))
            : asset.changePct;
        const next1D = [...(asset.series['1D'] ?? [])];
        if (next1D.length > 0) {
          next1D[next1D.length - 1] = {
            ...next1D[next1D.length - 1],
            priceUsd: livePrice,
          };
        }
        return {
          ...asset,
          priceUsd: livePrice,
          changeUsd,
          changePct,
          dayHighUsd: Math.max(asset.dayHighUsd, livePrice),
          dayLowUsd: Math.min(asset.dayLowUsd, livePrice),
          series: {
            ...asset.series,
            '1D': next1D,
          },
        };
      }

      const livePrice = liveMarkets.spcxLivePrice || asset.priceUsd;
      const changeUsd = Number((livePrice - asset.previousCloseUsd).toFixed(2));
      const changePct =
        asset.previousCloseUsd > 0
          ? Number(((changeUsd / asset.previousCloseUsd) * 100).toFixed(2))
          : asset.changePct;
      const next1D = [...(asset.series['1D'] ?? [])];
      if (next1D.length > 0) {
        next1D[next1D.length - 1] = {
          ...next1D[next1D.length - 1],
          priceUsd: livePrice,
        };
      }
      return {
        ...asset,
        priceUsd: livePrice,
        changeUsd,
        changePct,
        dayHighUsd: Math.max(asset.dayHighUsd, livePrice),
        dayLowUsd: Math.min(asset.dayLowUsd, livePrice),
        series: {
          ...asset.series,
          '1D': next1D,
        },
      };
    });
  }, [assets, liveMarkets.tslaLivePrice, liveMarkets.spcxLivePrice]);

  const tslaAsset = liveAssets.find((a) => a.symbol === 'TSLA') ?? null;
  const spcxAsset = liveAssets.find((a) => a.symbol === 'SPCX') ?? null;
  const activeAsset = liveAssets.find((a) => a.symbol === selectedSymbol) ?? liveAssets[0] ?? null;

  const chartData = useMemo(() => {
    if (!activeAsset) return [];
    const baseSeries = activeAsset.series[range] ?? [];
    return baseSeries.map((pt, idx) => {
      if (idx === baseSeries.length - 1) {
        return { ...pt, priceUsd: activeAsset.priceUsd };
      }
      return pt;
    });
  }, [activeAsset, range]);

  const periodReturn = useMemo(() => {
    if (!activeAsset || chartData.length < 2) {
      return { diffUsd: 0, diffPct: 0, baseline: activeAsset?.previousCloseUsd ?? 0, isPositive: true };
    }
    const baseline =
      range === '1D' ? activeAsset.previousCloseUsd : chartData[0].priceUsd;
    const latest = chartData[chartData.length - 1].priceUsd;
    const diffUsd = Number((latest - baseline).toFixed(2));
    const diffPct = baseline > 0 ? Number(((diffUsd / baseline) * 100).toFixed(2)) : 0;
    return { diffUsd, diffPct, baseline, isPositive: diffUsd >= 0 };
  }, [activeAsset, chartData, range]);

  // Base-100 Comparative Series (TSLA vs SPCX)
  const compareChartData = useMemo(() => {
    if (!tslaAsset || !spcxAsset) return [];
    const sTsla = tslaAsset.series[range] ?? [];
    const sSpcx = spcxAsset.series[range] ?? [];
    const len = Math.min(sTsla.length, sSpcx.length);
    if (len < 2) return [];
    const baseT = sTsla[0].priceUsd || 1;
    const baseS = sSpcx[0].priceUsd || 1;

    const rows = [];
    for (let i = 0; i < len; i += 1) {
      const tVal = i === len - 1 ? tslaAsset.priceUsd : sTsla[i].priceUsd;
      const sVal = i === len - 1 ? spcxAsset.priceUsd : sSpcx[i].priceUsd;
      rows.push({
        label: sTsla[i].label,
        tslaIdx: Number(((tVal / baseT) * 100).toFixed(2)),
        spcxIdx: Number(((sVal / baseS) * 100).toFixed(2)),
        tslaPrice: tVal,
        spcxPrice: sVal,
      });
    }
    return rows;
  }, [tslaAsset, spcxAsset, range]);

  // "What-If" Investment Simulator Calculations
  const simulation = useMemo(() => {
    const safeEur = Number.isFinite(simAmountEur) && simAmountEur > 0 ? simAmountEur : 1000;
    const computeReturnRatio = (asset: MarketAssetSnapshot | null): number => {
      if (!asset) return 1.15;
      const ser = asset.series[simHorizon] ?? [];
      if (ser.length < 2) return 1.12;
      const start = ser[0].priceUsd || asset.priceUsd;
      const end = asset.priceUsd;
      return start > 0 ? end / start : 1;
    };

    const tslaRatio = computeReturnRatio(tslaAsset);
    const spcxRatio = computeReturnRatio(spcxAsset);

    const activeRatio =
      simAllocation === 'TSLA'
        ? tslaRatio
        : simAllocation === 'SPCX'
          ? spcxRatio
          : (tslaRatio + spcxRatio) / 2;

    const projectedValueEur = Math.round(safeEur * activeRatio);
    const gainEur = projectedValueEur - safeEur;
    const gainPct = Number(((activeRatio - 1) * 100).toFixed(1));

    const amountUsd = safeEur * EUR_TO_USD;
    const tslaPriceNow = tslaAsset?.priceUsd || liveMarkets.tslaLivePrice || 358.36;
    const spcxPriceNow = spcxAsset?.priceUsd || liveMarkets.spcxLivePrice || 137.98;
    const equivalentTslaShares = amountUsd / tslaPriceNow;
    const equivalentSpcxShares = amountUsd / spcxPriceNow;

    return {
      safeEur,
      projectedValueEur,
      gainEur,
      gainPct,
      equivalentTslaShares,
      equivalentSpcxShares,
      tslaPriceNow,
      spcxPriceNow,
    };
  }, [simAmountEur, simAllocation, simHorizon, tslaAsset, spcxAsset, liveMarkets]);

  // 5-Year & Day Range Metrics for Momentum Radar
  const radarMetrics = useMemo(() => {
    if (!activeAsset) return null;
    const allPrices = [
      ...(activeAsset.series['1Y'] ?? []).map((p) => p.priceUsd),
      ...(activeAsset.series['5Y'] ?? []).map((p) => p.priceUsd),
      activeAsset.dayLowUsd,
      activeAsset.dayHighUsd,
      activeAsset.priceUsd,
    ];
    const min52 = Math.min(...allPrices);
    const max52 = Math.max(...allPrices);
    const rangePct =
      max52 > min52 ? Math.min(100, Math.max(0, ((activeAsset.priceUsd - min52) / (max52 - min52)) * 100)) : 50;

    const daySpan = activeAsset.dayHighUsd - activeAsset.dayLowUsd;
    const dayPosPct =
      daySpan > 0 ? Math.min(100, Math.max(0, ((activeAsset.priceUsd - activeAsset.dayLowUsd) / daySpan) * 100)) : 50;

    const momentumLabel =
      activeAsset.changePct >= 1.5
        ? 'Impulsion acheteuse marquée'
        : activeAsset.changePct >= 0
          ? 'Tendance positive régulière'
          : activeAsset.changePct <= -1.5
            ? 'Prise de bénéfices active'
            : 'Consolidation technique';

    return {
      min52,
      max52,
      rangePct,
      dayPosPct,
      momentumLabel,
    };
  }, [activeAsset]);

  const cleanWa = siteSettings.whatsappNumber.replace(/[^\d]/g, '');
  const whatsappUrl = `https://wa.me/${cleanWa}?text=${encodeURIComponent(siteSettings.whatsappPrefill)}`;
  const mailtoUrl = `mailto:${siteSettings.contactEmail}?subject=${encodeURIComponent('Demande d’informations — Marchés Tesla (TSLA) & SpaceX (SPCX)')}`;

  const simWhatsappMessage = `${siteSettings.whatsappPrefill} (${simulation.safeEur.toLocaleString('fr-FR')} € · ${
    simAllocation === 'MIX' ? 'TSLA & SPCX' : simAllocation
  })`;
  const simWhatsappUrl = `https://wa.me/${cleanWa}?text=${encodeURIComponent(simWhatsappMessage)}`;

  function prefillAndScrollToInquiry(opts: { asset: string; text: string }) {
    setAssetInterest(opts.asset);
    setMessage(opts.text);
    setInquirySent(false);
    setInquiryError(null);
    inquirySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast('Votre demande a été pré-remplie ci-dessous.');
  }

  function handleAddPriceAlert(e: FormEvent) {
    e.preventDefault();
    const val = Number(alertPriceInput);
    if (!Number.isFinite(val) || val <= 0) {
      showToast('Veuillez saisir un prix cible valide en USD.');
      return;
    }
    const next: PriceAlertItem = {
      id: `al-${Date.now()}`,
      symbol: alertSymbol,
      direction: alertDirection,
      targetPriceUsd: Number(val.toFixed(2)),
      createdAt: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    };
    setAlerts((prev) => [next, ...prev].slice(0, 5));
    showToast(`Alerte enregistrée : ${alertSymbol} ${alertDirection === 'below' ? 'sous' : 'au-dessus de'} $${val.toFixed(2)}.`);
  }

  async function handleInquirySubmit(e: FormEvent) {
    e.preventDefault();
    setInquiryError(null);
    setInquirySent(false);
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/investment/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          phoneWhatsapp,
          assetInterest,
          preferredChannel,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInquiryError(data.error || 'Impossible d’enregistrer votre demande.');
        return;
      }
      setInquirySent(true);
      setFullName('');
      setEmail('');
      setPhoneWhatsapp('');
      setMessage('');
      showToast('Votre demande a bien été transmise à notre équipe.');
    } catch {
      setInquiryError('Erreur réseau lors de l’envoi.');
    } finally {
      setSubmitting(false);
    }
  }

  const activeGuide = REGION_GUIDES[regionTab];

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-10 space-y-10 pb-24">
      {/* Header — Live Market Room Identity */}
      <div className="border-b border-black/10 pb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 text-xs font-medium text-[#8A8A8A]">
            <LivePulseDot isPositive={liveMarkets.tslaLiveChangePct >= 0} size="sm" />
            <span className="text-[#111111] font-semibold">Salle de Marché Vivante</span>
            <span aria-hidden="true">·</span>
            <span>{t('invest.kicker')}</span>
          </div>
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight">
            {siteSettings.investmentHeadline}
          </h1>
          <p className="text-sm text-[#8A8A8A] max-w-3xl leading-relaxed">
            {siteSettings.investmentContactNote}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#111111] text-white rounded-md hover:bg-[#1C1C1C] transition-colors"
          >
            <Activity className="w-3.5 h-3.5 text-[#E82127]" />
            <span>Analyser en direct avec un conseiller</span>
          </button>
          <button
            type="button"
            onClick={() => void loadMarkets(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border border-black/15 rounded-md hover:border-black/40 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {/* Dual Live Asset Cards: TSLA + SpaceX (SPCX) */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-44 bg-[#F4F4F4] rounded-lg animate-pulse" />
          <div className="h-44 bg-[#F4F4F4] rounded-lg animate-pulse" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {liveAssets.map((asset) => {
            const isSelected = asset.symbol === selectedSymbol;
            const positive = asset.changeUsd >= 0;
            const sparkPoints = asset.symbol === 'TSLA' ? liveMarkets.tslaPoints : liveMarkets.spcxPoints;
            const assetWhatsappUrl = whatsappUrl;

            return (
              <div key={asset.symbol} className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSymbol(asset.symbol);
                    setChartView('single');
                  }}
                  className={`w-full text-left border rounded-lg p-6 transition-all flex flex-col justify-between gap-4 ${
                    isSelected
                      ? 'border-[#111111] bg-[#111111] text-white shadow-sm'
                      : 'border-black/10 bg-white text-[#111111] hover:border-black/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className={`flex items-center gap-2 text-xs font-mono ${isSelected ? 'text-white/70' : 'text-[#8A8A8A]'}`}>
                        <LivePulseDot isPositive={positive} size="sm" />
                        <span>
                          {asset.exchange} : {asset.symbol} · {asset.sectorLabel}
                        </span>
                      </div>
                      <h2 className="font-display text-xl font-bold mt-1.5">{asset.companyName}</h2>
                    </div>

                    <AnimatedTrendSparkline
                      points={sparkPoints}
                      isPositive={positive}
                      width={78}
                      height={26}
                      showLeadDot
                    />
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-4 pt-3 border-t border-current/10">
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-2xl md:text-3xl font-bold tabular-nums">
                        ${asset.priceUsd.toFixed(2)}
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          positive ? 'text-emerald-400' : 'text-[#FF5A5F]'
                        } ${!isSelected && positive ? '!text-[#16A34A]' : ''} ${!isSelected && !positive ? '!text-[#DC2626]' : ''}`}
                      >
                        {positive ? '+' : ''}
                        {asset.changeUsd.toFixed(2)} $ ({positive ? '+' : ''}
                        {asset.changePct.toFixed(2)} %)
                      </span>
                    </div>
                    <span className={`font-mono text-xs tabular-nums ${isSelected ? 'text-white/75' : 'text-[#8A8A8A]'}`}>
                      Cap. : {asset.marketCapBillionsUsd.toLocaleString('fr-FR')} Md $
                    </span>
                  </div>
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={assetWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#E82127] text-white text-xs sm:text-sm font-semibold rounded-md hover:bg-[#c81b20] transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {t('invest.cta')} sur {asset.symbol} (${asset.priceUsd.toFixed(2)})
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setSimAllocation(asset.symbol);
                      simulatorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 border border-black/15 bg-white text-[#111111] text-xs sm:text-sm font-semibold rounded-md hover:border-[#111111] transition-colors whitespace-nowrap"
                  >
                    <SlidersHorizontal className="w-4 h-4 shrink-0 text-[#E82127]" />
                    <span>Simuler un montant sur {asset.symbol}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Main Chart + Session Metrics & Momentum Radar */}
      {activeAsset && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left 8 cols: Live Composed Chart / Comparative Base-100 Chart */}
            <div className="lg:col-span-8 border border-black/10 rounded-lg p-6 space-y-6 bg-white">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Single vs Base-100 Compare Toggle */}
                  <div className="inline-flex items-center gap-1 p-1 bg-[#F4F4F4] rounded-md">
                    <button
                      type="button"
                      onClick={() => setChartView('single')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                        chartView === 'single' ? 'bg-white text-[#111111] shadow-sm' : 'text-[#8A8A8A] hover:text-[#111111]'
                      }`}
                    >
                      Graphique {activeAsset.symbol}
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartView('compare')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                        chartView === 'compare' ? 'bg-white text-[#111111] shadow-sm' : 'text-[#8A8A8A] hover:text-[#111111]'
                      }`}
                    >
                      Comparer TSLA &amp; SpaceX (Base 100)
                    </button>
                  </div>

                  {/* Timeframe Selector */}
                  <div className="flex flex-wrap gap-1.5">
                    {(['1D', '1W', '1M', '3M', '6M', '1Y', '5Y'] as TimeRange[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRange(r)}
                        className={`px-2.5 py-1 text-xs font-mono rounded border transition-colors ${
                          range === r
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-white text-[#111111] border-black/15 hover:border-black/40'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                {chartView === 'single' ? (
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#8A8A8A] flex items-center gap-2">
                        <LivePulseDot isPositive={periodReturn.isPositive} size="sm" />
                        <span>
                          {activeAsset.exchange} : {activeAsset.symbol} · {activeAsset.marketStatus} ·{' '}
                          {feedMode === 'licensed_live' ? 'Flux API temps réel' : 'Cours dynamique synchronisé'}
                        </span>
                      </p>
                      <div className="flex items-baseline gap-4 mt-1">
                        <span className="font-mono text-3xl font-bold tabular-nums">
                          ${activeAsset.priceUsd.toFixed(2)}
                        </span>
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            periodReturn.isPositive ? 'text-[#16A34A]' : 'text-[#DC2626]'
                          }`}
                        >
                          {periodReturn.diffUsd >= 0 ? '+' : ''}
                          {periodReturn.diffUsd.toFixed(2)} $ ({periodReturn.diffPct >= 0 ? '+' : ''}
                          {periodReturn.diffPct.toFixed(2)} % sur {range})
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[#8A8A8A] font-mono">
                      Réf. période : ${periodReturn.baseline.toFixed(2)}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#8A8A8A]">
                        Performance relative normalisée à 100 au début de la période ({range})
                      </p>
                      <div className="flex flex-wrap items-center gap-5 mt-1.5 text-xs font-mono font-semibold">
                        <span className="inline-flex items-center gap-2 text-[#111111]">
                          <span className="w-3 h-0.5 bg-[#111111] inline-block" />
                          TSLA : Base 100 →{' '}
                          {compareChartData.length > 0
                            ? `${compareChartData[compareChartData.length - 1].tslaIdx.toFixed(1)}`
                            : '100'}
                        </span>
                        <span className="inline-flex items-center gap-2 text-[#E82127]">
                          <span className="w-3 h-0.5 bg-[#E82127] inline-block" />
                          SPCX : Base 100 →{' '}
                          {compareChartData.length > 0
                            ? `${compareChartData[compareChartData.length - 1].spcxIdx.toFixed(1)}`
                            : '100'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Recharts Canvas */}
              <div className="h-80 w-full">
                {chartView === 'single' ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="assetGradDynamic" x1="0" y1="0" x2="0" y2="1">
                          <stop
                            offset="5%"
                            stopColor={periodReturn.isPositive ? '#16A34A' : '#E82127'}
                            stopOpacity={0.24}
                          />
                          <stop
                            offset="95%"
                            stopColor={periodReturn.isPositive ? '#16A34A' : '#E82127'}
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(17,17,17,0.08)" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#8A8A8A' }} />
                      <YAxis
                        yAxisId="price"
                        domain={['auto', 'auto']}
                        tick={{ fontSize: 11, fill: '#8A8A8A' }}
                        tickFormatter={(v) => `$${v}`}
                      />
                      <YAxis yAxisId="vol" orientation="right" hide domain={[0, (dataMax: number) => Math.max(1, dataMax * 4.5)]} />
                      <Tooltip
                        formatter={(val: any, name: any) =>
                          name === 'volume'
                            ? [new Intl.NumberFormat('fr-FR').format(Number(val)), 'Volume']
                            : [`$${Number(val).toFixed(2)}`, activeAsset.symbol]
                        }
                        contentStyle={{ fontSize: '12px', borderRadius: '6px', border: '1px solid rgba(17,17,17,0.12)' }}
                      />
                      <ReferenceLine
                        yAxisId="price"
                        y={periodReturn.baseline}
                        stroke="rgba(17,17,17,0.35)"
                        strokeDasharray="4 4"
                      />
                      <Bar
                        yAxisId="vol"
                        dataKey="volume"
                        fill="rgba(17,17,17,0.09)"
                        radius={[2, 2, 0, 0]}
                        barSize={16}
                      />
                      <Area
                        yAxisId="price"
                        type="monotone"
                        dataKey="priceUsd"
                        stroke={periodReturn.isPositive ? '#16A34A' : '#E82127'}
                        strokeWidth={2.2}
                        fillOpacity={1}
                        fill="url(#assetGradDynamic)"
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={compareChartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(17,17,17,0.08)" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#8A8A8A' }} />
                      <YAxis
                        domain={['auto', 'auto']}
                        tick={{ fontSize: 11, fill: '#8A8A8A' }}
                        tickFormatter={(v) => `${v}`}
                      />
                      <Tooltip
                        formatter={(val: any, name: any, item: any) => {
                          if (name === 'tslaIdx') {
                            return [`${val} (soit $${Number(item.payload.tslaPrice).toFixed(2)})`, 'TSLA (Base 100)'];
                          }
                          return [`${val} (soit $${Number(item.payload.spcxPrice).toFixed(2)})`, 'SpaceX SPCX (Base 100)'];
                        }}
                        contentStyle={{ fontSize: '12px', borderRadius: '6px', border: '1px solid rgba(17,17,17,0.12)' }}
                      />
                      <ReferenceLine y={100} stroke="rgba(17,17,17,0.28)" strokeDasharray="4 4" />
                      <Line
                        type="monotone"
                        dataKey="tslaIdx"
                        stroke="#111111"
                        strokeWidth={2.3}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="spcxIdx"
                        stroke="#E82127"
                        strokeWidth={2.3}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="border-t border-black/10 pt-4 text-xs text-[#8A8A8A] space-y-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span>Source : {activeAsset.source}</span>
                  <span>
                    Horodatage : {new Date(activeAsset.asOfIso).toLocaleString('fr-FR')} ({activeAsset.timezone})
                  </span>
                </div>
                <p>{activeAsset.delayNote}</p>
              </div>
            </div>

            {/* Right 4 cols: Session Radar + Fundamentals */}
            <div className="lg:col-span-4 space-y-6">
              {/* Momentum & Range Radar */}
              {radarMetrics && (
                <div className="border border-black/10 rounded-lg p-5 space-y-4 bg-[#F4F4F4]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold">Radar de Tendance ({activeAsset.symbol})</h3>
                    <span
                      className={`text-xs font-semibold ${
                        activeAsset.changePct >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {radarMetrics.momentumLabel}
                    </span>
                  </div>

                  {/* Intraday Range Bar */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-mono text-[#8A8A8A]">
                      <span>Bas séance ${activeAsset.dayLowUsd.toFixed(2)}</span>
                      <span>Haut ${activeAsset.dayHighUsd.toFixed(2)}</span>
                    </div>
                    <div className="h-2 w-full bg-black/10 rounded-full relative overflow-hidden">
                      <div
                        className={`h-full rounded-full ${activeAsset.changePct >= 0 ? 'bg-[#16A34A]' : 'bg-[#E82127]'}`}
                        style={{ width: `${Math.max(8, radarMetrics.dayPosPct)}%` }}
                      />
                    </div>
                  </div>

                  {/* Multi-year Corridor */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex justify-between text-[11px] font-mono text-[#8A8A8A]">
                      <span>Plancher ref. ${radarMetrics.min52.toFixed(0)}</span>
                      <span>Sommet ref. ${radarMetrics.max52.toFixed(0)}</span>
                    </div>
                    <div className="h-2 w-full bg-black/10 rounded-full relative overflow-hidden">
                      <div
                        className="h-full bg-[#111111] rounded-full"
                        style={{ width: `${Math.max(8, radarMetrics.rangePct)}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-black/10 text-xs">
                    <div>
                      <p className="text-[#8A8A8A]">Clôture préc.</p>
                      <p className="font-mono font-semibold tabular-nums">${activeAsset.previousCloseUsd.toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-[#8A8A8A]">Ouverture</p>
                      <p className="font-mono font-semibold tabular-nums">${activeAsset.openUsd.toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-[#8A8A8A]">Volume séance</p>
                      <p className="font-mono font-semibold tabular-nums">
                        {new Intl.NumberFormat('fr-FR').format(activeAsset.volume)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#8A8A8A]">Capitalisation</p>
                      <p className="font-mono font-semibold tabular-nums">
                        {activeAsset.marketCapBillionsUsd.toLocaleString('fr-FR')} Md $
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Fundamentals + SEC Filings */}
              <div className="border border-black/10 rounded-lg p-5 space-y-3 bg-white">
                <h3 className="font-display text-base font-bold">
                  Fondamentaux ({activeAsset.financials.period})
                </h3>
                <p className="text-xs text-[#8A8A8A] leading-relaxed">{activeAsset.summary}</p>
                <div className="space-y-2 text-xs pt-2 border-t border-black/10">
                  <div className="flex justify-between">
                    <span className="text-[#8A8A8A]">Chiffre d’affaires</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {activeAsset.financials.revenueBillionsUsd} Md $
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8A8A]">Résultat opérationnel</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {activeAsset.financials.operatingIncomeBillionsUsd} Md $
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8A8A]">Marge opérationnelle</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {activeAsset.financials.operatingMarginPct} %
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8A8A]">Free Cash Flow</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {activeAsset.financials.freeCashFlowBillionsUsd} Md $
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8A8A]">{activeAsset.financials.operationalKpiLabel}</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {activeAsset.financials.operationalKpiValue}
                    </span>
                  </div>
                </div>

                {activeAsset.secFilings && activeAsset.secFilings.length > 0 && (
                  <div className="pt-3 border-t border-black/10 space-y-2">
                    <p className="text-xs font-semibold text-[#111111]">
                      Dépôts officiels SEC EDGAR
                    </p>
                    <ul className="space-y-1.5 text-[11px]">
                      {activeAsset.secFilings.map((filing) => (
                        <li key={filing.id} className="flex items-center justify-between gap-2">
                          <a
                            href={filing.filingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#111111] hover:text-[#E82127] underline underline-offset-2 truncate"
                          >
                            Form {filing.formType} · {filing.description}
                          </a>
                          <span className="font-mono text-[#8A8A8A] tabular-nums shrink-0">
                            {filing.filedAt}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Interactive "What-If" Investment Simulator & Instant Share Converter */}
          <section
            ref={simulatorSectionRef}
            className="border border-black/15 rounded-lg bg-[#111111] text-white p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
          >
            <div className="lg:col-span-6 space-y-5">
              <div className="space-y-1.5">
                <p className="text-xs font-mono text-white/65">Simulateur d’impact &amp; Convertisseur en direct</p>
                <h2 className="font-display text-2xl md:text-3xl font-bold">
                  Et si vous placiez votre capital sur TSLA ou SpaceX ?
                </h2>
                <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                  Calculez instantanément l’équivalent en actions au cours de la seconde et mesurez la trajectoire
                  historique selon votre horizon.
                </p>
              </div>

              {/* Amount Presets & Input */}
              <div className="space-y-2">
                <label htmlFor="sim-amount" className="block text-xs text-white/70 font-medium">
                  Montant à simuler (EUR)
                </label>
                <div className="flex flex-wrap gap-2">
                  {[500, 1500, 5000, 15000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSimAmountEur(preset)}
                      className={`px-3 py-1.5 text-xs font-mono font-semibold rounded border transition-colors ${
                        simAmountEur === preset
                          ? 'bg-[#E82127] text-white border-[#E82127]'
                          : 'bg-white/5 text-white border-white/15 hover:border-white/40'
                      }`}
                    >
                      {preset.toLocaleString('fr-FR')} €
                    </button>
                  ))}
                  <input
                    id="sim-amount"
                    type="number"
                    min={50}
                    step={50}
                    value={simAmountEur}
                    onChange={(e) => setSimAmountEur(Math.max(50, Number(e.target.value) || 0))}
                    className="w-28 px-3 py-1.5 text-xs font-mono bg-white/10 border border-white/20 rounded text-white focus:outline-none focus:border-white"
                  />
                </div>
              </div>

              {/* Asset Allocation + Horizon */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs text-white/70 font-medium">Répartition cible</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'TSLA', label: '100% TSLA' },
                        { id: 'SPCX', label: '100% SPCX' },
                        { id: 'MIX', label: 'Mix 50/50' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSimAllocation(opt.id)}
                        className={`py-2 px-2 text-xs font-semibold rounded border transition-colors ${
                          simAllocation === opt.id
                            ? 'bg-white text-[#111111] border-white'
                            : 'bg-white/5 text-white/80 border-white/15 hover:border-white/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs text-white/70 font-medium">Horizon comparatif historique</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['1M', '6M', '1Y', '5Y'] as SimHorizon[]).map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setSimHorizon(h)}
                        className={`py-2 text-xs font-mono font-semibold rounded border transition-colors ${
                          simHorizon === h
                            ? 'bg-white text-[#111111] border-white'
                            : 'bg-white/5 text-white/80 border-white/15 hover:border-white/40'
                        }`}
                      >
                        {h === '1M' ? '1 mois' : h === '6M' ? '6 mois' : h === '1Y' ? '1 an' : '5 ans'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Simulator Results & Immediate Conversion Triggers */}
            <div className="lg:col-span-6 bg-white text-[#111111] rounded-lg p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4 border-b border-black/10 pb-4">
                <div>
                  <p className="text-xs text-[#8A8A8A]">Projection sur historique ({simHorizon})</p>
                  <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums mt-1">
                    {simulation.projectedValueEur.toLocaleString('fr-FR')} €
                  </p>
                  <p
                    className={`font-mono text-xs font-semibold mt-0.5 tabular-nums ${
                      simulation.gainEur >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {simulation.gainEur >= 0 ? '+' : ''}
                    {simulation.gainEur.toLocaleString('fr-FR')} € ({simulation.gainPct >= 0 ? '+' : ''}
                    {simulation.gainPct}%)
                  </p>
                </div>

                <div className="border-l border-black/10 pl-4 space-y-1.5">
                  <p className="text-xs text-[#8A8A8A]">Équivalent au cours actuel</p>
                  <p className="font-mono text-sm font-bold tabular-nums">
                    ≈ {simulation.equivalentTslaShares.toFixed(2)} actions TSLA
                  </p>
                  <p className="font-mono text-sm font-bold tabular-nums text-[#E82127]">
                    ≈ {simulation.equivalentSpcxShares.toFixed(2)} actions SPCX
                  </p>
                  <p className="text-[11px] text-[#8A8A8A]">Base taux ~{EUR_TO_USD} USD/EUR</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a
                  href={simWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#E82127] text-white text-xs sm:text-sm font-semibold rounded-md hover:bg-[#c81b20] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Investir ces {simulation.safeEur.toLocaleString('fr-FR')} €</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    prefillAndScrollToInquiry({
                      asset: simAllocation === 'MIX' ? 'TSLA & SPCX' : simAllocation,
                      text: `Bonjour, j’ai simulé un placement de ${simulation.safeEur.toLocaleString('fr-FR')} € sur ${
                        simAllocation === 'MIX' ? 'TSLA & SpaceX (50/50)' : simAllocation
                      } (soit ~${simulation.equivalentTslaShares.toFixed(2)} TSLA / ~${simulation.equivalentSpcxShares.toFixed(2)} SPCX). Quel courtier me recommandez-vous pour démarrer ?`,
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#111111] text-white text-xs sm:text-sm font-semibold rounded-md hover:bg-[#1C1C1C] transition-colors"
                >
                  <span>Recevoir mon plan courtier</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-[#8A8A8A]">
                Simulation basée sur les séries historiques documentaires : les performances passées ne préjugent pas
                des fluctuations futures.
              </p>
            </div>
          </section>

          {/* Radar "Pourquoi ça bouge ?" : Catalysts + Mobility-to-Capital Bridge */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold">Pourquoi ça bouge ? Catalyseurs clés TSLA &amp; SpaceX</h2>
                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  className="text-xs font-semibold text-[#E82127] hover:underline inline-flex items-center gap-1"
                >
                  <span>Ouvrir l’analyse complète</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {MARKET_CATALYSTS.map((cat) => (
                  <div
                    key={cat.id}
                    className="border border-black/10 rounded-lg p-5 bg-white flex flex-col justify-between gap-4 hover:border-black/30 transition-colors"
                  >
                    <div className="space-y-1.5">
                      <p className="text-xs font-mono text-[#8A8A8A]">
                        <span className={cat.symbol === 'TSLA' ? 'text-[#111111] font-bold' : 'text-[#E82127] font-bold'}>
                          {cat.symbol}
                        </span>{' '}
                        · {cat.period}
                      </p>
                      <h3 className="font-display text-sm font-bold text-[#111111]">{cat.title}</h3>
                      <p className="text-xs text-[#8A8A8A] leading-relaxed">{cat.impact}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setChatOpen(true)}
                      className="text-left text-xs font-semibold text-[#111111] hover:text-[#E82127] inline-flex items-center gap-1"
                    >
                      <span>Poser une question sur ce catalyseur</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* VoltAxis Exclusive Mobility x Capital Bridge */}
            <div className="lg:col-span-4 border border-black/10 rounded-lg p-6 bg-[#F4F4F4] flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#8A8A8A] inline-flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#E82127]" />
                  <span>Écosystème VoltAxis · Mobilité &amp; Capital</span>
                </p>
                <h3 className="font-display text-lg font-bold">
                  Votre projet Tesla face aux marchés TSLA &amp; SpaceX
                </h3>
                <p className="text-xs text-[#8A8A8A] leading-relaxed">
                  Un apport véhicule MY TESLA PLAN (ex. 12 000 € sans crédit bancaire) et une allocation boursière
                  TSLA / SPCX suivent deux logiques distinctes : usage immédiat du véhicule d’un côté, exposition au
                  capital industriel de l’autre.
                </p>
              </div>
              <div className="space-y-2.5 border-t border-black/10 pt-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#8A8A8A]">Apport type MY TESLA PLAN</span>
                  <span className="font-mono font-bold">12 000 € (0% intérêt)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8A8A8A]">Équiv. boursier TSLA</span>
                  <span className="font-mono font-semibold">
                    ~{((12000 * EUR_TO_USD) / (tslaAsset?.priceUsd || 358.36)).toFixed(1)} actions
                  </span>
                </div>
              </div>
              <Link
                to="/acquisition"
                className="inline-flex items-center justify-between px-4 py-2.5 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] transition-colors"
              >
                <span>Découvrir MY TESLA PLAN</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Price Target Alerts + Regional Access Guide */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Price Alert Widget */}
            <div className="lg:col-span-5 border border-black/10 rounded-lg p-6 bg-white space-y-4">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#E82127]" />
                <h3 className="font-display text-base font-bold">Alerte de cours cible (TSLA / SPCX)</h3>
              </div>
              <p className="text-xs text-[#8A8A8A]">
                Fixez un seuil de surveillance pour ne rater aucune fenêtre de fluctuation.
              </p>

              <form onSubmit={handleAddPriceAlert} className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={alertSymbol}
                    onChange={(e) => {
                      const next = e.target.value as 'TSLA' | 'SPCX';
                      setAlertSymbol(next);
                      setAlertPriceInput(next === 'TSLA' ? '345' : '130');
                    }}
                    className="px-2.5 py-2 text-xs font-semibold border border-black/15 rounded-md bg-white"
                  >
                    <option value="TSLA">TSLA</option>
                    <option value="SPCX">SPCX</option>
                  </select>
                  <select
                    value={alertDirection}
                    onChange={(e) => setAlertDirection(e.target.value as 'below' | 'above')}
                    className="px-2.5 py-2 text-xs border border-black/15 rounded-md bg-white"
                  >
                    <option value="below">Sous $</option>
                    <option value="above">Au-dessus $</option>
                  </select>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    value={alertPriceInput}
                    onChange={(e) => setAlertPriceInput(e.target.value)}
                    className="px-2.5 py-2 text-xs font-mono border border-black/15 rounded-md"
                    placeholder="345"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="submit"
                    className="py-2 px-3 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C]"
                  >
                    Enregistrer l’alerte
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      prefillAndScrollToInquiry({
                        asset: alertSymbol,
                        text: `Merci de me prévenir dès que ${alertSymbol} passe ${
                          alertDirection === 'below' ? 'sous' : 'au-dessus de'
                        } $${alertPriceInput} et de m’indiquer quel courtier utiliser.`,
                      })
                    }
                    className="py-2 px-3 border border-black/15 text-[#111111] text-xs font-semibold rounded-md hover:border-[#111111]"
                  >
                    Recevoir par WhatsApp
                  </button>
                </div>
              </form>

              {alerts.length > 0 && (
                <div className="pt-3 border-t border-black/10 space-y-2">
                  <p className="text-[11px] font-semibold text-[#8A8A8A]">Vos seuils actifs</p>
                  {alerts.map((al) => (
                    <div
                      key={al.id}
                      className="flex items-center justify-between text-xs py-1.5 px-2.5 bg-[#F4F4F4] rounded"
                    >
                      <span className="font-mono font-semibold">
                        {al.symbol} {al.direction === 'below' ? '<' : '>'} ${al.targetPriceUsd.toFixed(2)}
                      </span>
                      <div className="flex items-center gap-2 text-[#8A8A8A]">
                        <span className="text-[10px]">{al.createdAt}</span>
                        <button
                          type="button"
                          onClick={() => setAlerts((prev) => prev.filter((item) => item.id !== al.id))}
                          aria-label="Supprimer cette alerte"
                          className="hover:text-[#E82127]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Express Country Access Guide */}
            <div className="lg:col-span-7 border border-black/10 rounded-lg p-6 bg-white space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Globe2 className="w-4 h-4 text-[#E82127]" />
                  <h3 className="font-display text-base font-bold">Comment accéder concrètement à TSLA &amp; SPCX ?</h3>
                </div>
                <div className="inline-flex items-center gap-1 p-1 bg-[#F4F4F4] rounded-md">
                  {(['FR', 'EU', 'INTL'] as RegionGuide[]).map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => setRegionTab(reg)}
                      className={`px-3 py-1 text-xs font-semibold rounded transition-colors ${
                        regionTab === reg ? 'bg-white text-[#111111] shadow-sm' : 'text-[#8A8A8A]'
                      }`}
                    >
                      {REGION_GUIDES[reg].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 bg-[#F4F4F4] rounded-md space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#111111]">{activeGuide.title}</p>
                  <span className="text-xs font-mono font-semibold text-[#E82127]">{activeGuide.accountType}</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#111111]/80 list-disc pl-4">
                  {activeGuide.points.map((pt) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-[#8A8A8A]">
                  Aucun passage d’ordre sur VoltAxis · Orientation personnalisée gratuite.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    prefillAndScrollToInquiry({
                      asset: 'TSLA & SPCX',
                      text: `Bonjour, je réside dans la zone « ${activeGuide.label} » et je souhaite recevoir votre feuille de route courtier (${activeGuide.accountType}) pour investir sur Tesla (TSLA) et SpaceX (SPCX).`,
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] transition-colors"
                >
                  <span>Recevoir ma feuille de route ({activeGuide.label})</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Historical Valuation Milestones */}
          {activeAsset.valuationMilestones && activeAsset.valuationMilestones.length > 0 && (
            <div className="border border-black/10 rounded-lg overflow-hidden bg-white">
              <div className="bg-[#F4F4F4] px-6 py-3.5 border-b border-black/10">
                <h3 className="font-display text-sm font-bold">
                  Repères d’évolution et de valorisation — {activeAsset.companyName} ({activeAsset.symbol})
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-black/10">
                {activeAsset.valuationMilestones.map((m) => (
                  <div key={m.dateLabel} className="p-5 space-y-1.5">
                    <p className="text-xs font-mono text-[#8A8A8A]">{m.dateLabel}</p>
                    <p className="font-mono text-lg font-bold tabular-nums">
                      {m.valuationBillionsUsd.toLocaleString('fr-FR')} Md $
                    </p>
                    <p className="text-xs font-semibold">{m.stage}</p>
                    <p className="text-xs text-[#8A8A8A]">{m.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Prominent Investir CTA directly before the individual advisory section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-black/10 rounded-lg p-6 bg-[#F4F4F4]">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#8A8A8A]">
            {activeAsset ? `${activeAsset.companyName} (${activeAsset.symbol}) · $${activeAsset.priceUsd.toFixed(2)}` : 'Tesla (TSLA) & SpaceX (SPCX)'}
          </p>
          <p className="font-display text-lg font-bold text-[#111111]">
            Prêt à passer à l’action sur Tesla ou SpaceX ?
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 bg-[#E82127] text-white text-sm font-semibold rounded-md hover:bg-[#c81b20] transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>{t('invest.cta')} maintenant</span>
          </a>
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-[#111111] text-white text-sm font-semibold rounded-md hover:bg-[#1C1C1C] transition-colors whitespace-nowrap"
          >
            <TrendingUp className="w-4 h-4 text-[#E82127]" />
            <span>Préparer dans le Chat</span>
          </button>
        </div>
      </div>

      {/* Direct WhatsApp & Email Advisory Contact Section */}
      <section
        ref={inquirySectionRef}
        className="border border-black/15 rounded-lg bg-[#111111] text-white p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        <div className="lg:col-span-5 space-y-5">
          <p className="text-xs font-mono text-white/70">Accompagnement individuel · Paiement sur ce site</p>
          <h2 className="font-display text-2xl md:text-3xl font-bold leading-tight">
            Besoin d’explications pour investir sur Tesla ou SpaceX ?
          </h2>
          <p className="text-sm text-white/80 leading-relaxed">
            Écrivez-nous directement sur WhatsApp ou par e-mail. Nous répondons à vos questions sur les fluctuations
            des marchés et nous vous envoyons nos recommandations personnalisées sur les meilleurs courtiers adaptés à
            votre situation.
          </p>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-3 pt-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2.5 px-5 py-3.5 bg-[#16A34A] text-white text-sm font-semibold rounded-md hover:bg-[#15803d] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Écrire sur WhatsApp ({siteSettings.whatsappNumber})</span>
            </a>

            <a
              href={mailtoUrl}
              className="inline-flex items-center justify-center gap-2.5 px-5 py-3.5 bg-white text-[#111111] text-sm font-semibold rounded-md hover:bg-white/90 transition-colors"
            >
              <Mail className="w-4 h-4" />
              <span>Écrire par e-mail ({siteSettings.contactEmail})</span>
            </a>
          </div>
        </div>

        <form
          onSubmit={handleInquirySubmit}
          className="lg:col-span-7 bg-white text-[#111111] rounded-lg p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-black/10 pb-3">
            <h3 className="font-display text-base font-bold">Demander à être contacté</h3>
            <span className="text-[11px] text-[#8A8A8A]">Réponse par WhatsApp ou E-mail</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="inq-name" className="block text-xs font-medium mb-1">
                Nom complet
              </label>
              <input
                id="inq-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 border border-black/15 rounded-md text-sm"
                placeholder="Camille Laurent"
              />
            </div>
            <div>
              <label htmlFor="inq-email" className="block text-xs font-medium mb-1">
                Adresse e-mail
              </label>
              <input
                id="inq-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-black/15 rounded-md text-sm"
                placeholder="vous@exemple.fr"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="inq-wa" className="block text-xs font-medium mb-1">
                Numéro WhatsApp
              </label>
              <input
                id="inq-wa"
                type="text"
                value={phoneWhatsapp}
                onChange={(e) => setPhoneWhatsapp(e.target.value)}
                className="w-full px-3 py-2 border border-black/15 rounded-md text-sm"
                placeholder="+33 6 ..."
              />
            </div>
            <div>
              <label htmlFor="inq-asset" className="block text-xs font-medium mb-1">
                Actif concerné
              </label>
              <select
                id="inq-asset"
                value={assetInterest}
                onChange={(e) => setAssetInterest(e.target.value)}
                className="w-full px-3 py-2 border border-black/15 rounded-md text-sm bg-white"
              >
                <option value="TSLA & SPCX">Tesla (TSLA) &amp; SpaceX (SPCX)</option>
                <option value="TSLA">Tesla (NASDAQ : TSLA)</option>
                <option value="SPCX">SpaceX (NASDAQ : SPCX)</option>
              </select>
            </div>
            <div>
              <label htmlFor="inq-chan" className="block text-xs font-medium mb-1">
                Canal préféré
              </label>
              <select
                id="inq-chan"
                value={preferredChannel}
                onChange={(e) => setPreferredChannel(e.target.value as 'whatsapp' | 'email')}
                className="w-full px-3 py-2 border border-black/15 rounded-md text-sm bg-white"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="email">E-mail</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="inq-msg" className="block text-xs font-medium mb-1">
              Votre question
            </label>
            <textarea
              id="inq-msg"
              required
              minLength={8}
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3 py-2 border border-black/15 rounded-md text-sm"
              placeholder="Je souhaite comprendre les cours actuels et savoir quel courtier utiliser depuis mon pays..."
            />
          </div>

          {inquiryError && <p className="text-xs text-[#DC2626] font-medium">{inquiryError}</p>}
          {inquirySent && (
            <p className="text-xs text-[#16A34A] font-semibold">
              Demande enregistrée. Notre équipe vous répondra via {preferredChannel === 'whatsapp' ? 'WhatsApp' : 'e-mail'}.
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] transition-colors disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Envoi...' : 'Envoyer ma demande'}</span>
          </button>
        </form>
      </section>

      {/* Mandatory Risk Disclosures */}
      {warnings.length > 0 && (
        <div className="border border-black/10 rounded-lg p-6 bg-[#F4F4F4] space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#111111]">
            <AlertTriangle className="w-4 h-4 text-[#E82127]" />
            <span>Mentions d’information et avertissements sur les marchés financiers</span>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-[#111111]/80 list-disc pl-4">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Sticky Bottom Live Conversion Bar (appears on scroll, clears floating chat button) */}
      {showStickyBar && (
        <div className="fixed bottom-0 left-0 right-0 z-30 bg-[#111111]/95 backdrop-blur border-t border-white/15 text-white px-4 py-3 pr-44 sm:pr-52 transition-transform">
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
            <div className="hidden md:flex items-center gap-5 text-xs">
              <span className="inline-flex items-center gap-2">
                <LivePulseDot isPositive={liveMarkets.tslaLiveChangePct >= 0} size="sm" />
                <span className="font-semibold">TSLA</span>
                <span className="font-mono font-bold tabular-nums">${liveMarkets.tslaLivePrice.toFixed(2)}</span>
                <span
                  className={`font-mono ${
                    liveMarkets.tslaLiveChangePct >= 0 ? 'text-emerald-400' : 'text-[#FF5A5F]'
                  }`}
                >
                  {liveMarkets.tslaLiveChangePct >= 0 ? '+' : ''}
                  {liveMarkets.tslaLiveChangePct.toFixed(2)}%
                </span>
              </span>
              <span className="text-white/20">|</span>
              <span className="inline-flex items-center gap-2">
                <LivePulseDot isPositive={liveMarkets.spcxTrendPct >= 0} size="sm" />
                <span className="font-semibold">SPCX</span>
                <span className="font-mono font-bold tabular-nums">${liveMarkets.spcxLivePrice.toFixed(2)}</span>
                <span
                  className={`font-mono ${
                    liveMarkets.spcxTrendPct >= 0 ? 'text-emerald-400' : 'text-[#FF5A5F]'
                  }`}
                >
                  {liveMarkets.spcxTrendPct >= 0 ? '+' : ''}
                  {liveMarkets.spcxTrendPct.toFixed(2)}%
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={() => inquirySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="hidden sm:inline-flex items-center px-3.5 py-2 text-xs font-semibold border border-white/25 rounded hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                Être rappelé
              </button>
              <a
                href={simWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#E82127] text-white text-xs font-semibold rounded hover:bg-[#c81b20] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Investir maintenant</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
