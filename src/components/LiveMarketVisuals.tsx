import { useId, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowUpRight } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';

export function LivePulseDot({
  isPositive,
  size = 'sm',
}: {
  isPositive: boolean;
  size?: 'sm' | 'md';
}) {
  const colorClass = isPositive ? 'bg-emerald-400' : 'bg-[#E82127]';
  const dim = size === 'md' ? 'w-2.5 h-2.5' : 'w-2 h-2';

  return (
    <span className={`relative inline-flex items-center justify-center shrink-0 ${dim}`} aria-hidden="true">
      <span className={`va-pulse-ring absolute inset-0 rounded-full ${colorClass} opacity-75`} />
      <span className={`relative rounded-full ${dim} ${colorClass}`} />
    </span>
  );
}

export function AnimatedTrendSparkline({
  points,
  isPositive,
  width = 48,
  height = 18,
  showLeadDot = true,
  className = '',
}: {
  points: number[];
  isPositive: boolean;
  width?: number;
  height?: number;
  showLeadDot?: boolean;
  className?: string;
}) {
  const gradId = useId().replace(/:/g, '');
  const strokeColor = isPositive ? '#10B981' : '#E82127';

  const { linePath, areaPath, lastPoint } = useMemo(() => {
    const safePts = points.length >= 2 ? points : [100, 101];
    const min = Math.min(...safePts);
    const max = Math.max(...safePts);
    const span = max - min || 1;
    const padX = 2.5;
    const padY = 2.5;
    const innerW = Math.max(4, width - padX * 2);
    const innerH = Math.max(4, height - padY * 2);

    const coords = safePts.map((val, idx) => {
      const x = padX + (idx / (safePts.length - 1)) * innerW;
      const y = padY + innerH - ((val - min) / span) * innerH;
      return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
    });

    const line = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
      .join(' ');
    const area = `${line} L ${coords[coords.length - 1].x} ${height} L ${coords[0].x} ${height} Z`;
    return {
      linePath: line,
      areaPath: area,
      lastPoint: coords[coords.length - 1],
    };
  }, [points, width, height]);

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className={`overflow-visible shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        stroke={strokeColor}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="transition-all duration-500 ease-out"
      />
      {showLeadDot && (
        <>
          <circle
            cx={lastPoint.x}
            cy={lastPoint.y}
            r="3.2"
            fill={strokeColor}
            opacity="0.3"
            className="animate-ping"
            style={{ transformOrigin: `${lastPoint.x}px ${lastPoint.y}px` }}
          />
          <circle cx={lastPoint.x} cy={lastPoint.y} r="1.9" fill={strokeColor} />
        </>
      )}
    </svg>
  );
}

export function LiveMarketTickerBar() {
  const { liveMarkets, siteSettings, setChatOpen } = usePlatform();
  const tslaUp = liveMarkets.tslaLiveChangePct >= 0;
  const spcxUp = liveMarkets.spcxTrendPct >= 0;
  const ethRate = Math.round(siteSettings.cryptoEthEurRate || 3200);

  const renderCycle = (cycleKey: string) => (
    <div key={cycleKey} className="flex items-center shrink-0">
      {/* TSLA NASDAQ Segment */}
      <Link
        to="/investissement"
        className="inline-flex items-center gap-2.5 px-5 py-1 text-[11px] hover:bg-white/5 transition-colors whitespace-nowrap"
      >
        <LivePulseDot isPositive={tslaUp} />
        <span className="font-semibold tracking-wider text-white/95 uppercase">NASDAQ · TSLA</span>
        <span className="font-mono font-bold text-white tabular-nums">
          ${liveMarkets.tslaLivePrice.toFixed(2)}
        </span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            tslaUp ? 'text-emerald-400' : 'text-[#FF5A5F]'
          }`}
        >
          {tslaUp ? '+' : ''}
          {liveMarkets.tslaLiveChangePct.toFixed(2)}%
        </span>
        <AnimatedTrendSparkline
          points={liveMarkets.tslaPoints}
          isPositive={tslaUp}
          width={42}
          height={14}
          showLeadDot
        />
        <span className="text-white/45 hidden sm:inline">Énergie & Robotaxi</span>
      </Link>

      <span className="text-white/15 select-none">|</span>

      {/* SpaceX Market Segment */}
      <Link
        to="/investissement"
        className="inline-flex items-center gap-2.5 px-5 py-1 text-[11px] hover:bg-white/5 transition-colors whitespace-nowrap"
      >
        <LivePulseDot isPositive={spcxUp} />
        <span className="font-semibold tracking-wider text-white/95 uppercase">NASDAQ · SPCX</span>
        <span className="font-mono font-bold text-white tabular-nums">
          ${liveMarkets.spcxLivePrice.toFixed(2)}
        </span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            spcxUp ? 'text-emerald-400' : 'text-[#FF5A5F]'
          }`}
        >
          {spcxUp ? '+' : ''}
          {liveMarkets.spcxTrendPct.toFixed(2)}%
        </span>
        <AnimatedTrendSparkline
          points={liveMarkets.spcxPoints}
          isPositive={spcxUp}
          width={42}
          height={14}
          showLeadDot
        />
        <span className="text-white/45 hidden sm:inline">SpaceX · Cap ~${Math.round(liveMarkets.spcxValuationB).toLocaleString('fr-FR')} Md$</span>
      </Link>

      <span className="text-white/15 select-none">|</span>

      {/* MetaMask ETH/EUR Reference Segment */}
      <Link
        to="/acquisition"
        className="inline-flex items-center gap-2 px-5 py-1 text-[11px] hover:bg-white/5 transition-colors whitespace-nowrap"
      >
        <span className="font-semibold text-white/75 uppercase tracking-wider">MY TESLA PLAN · ETH</span>
        <span className="font-mono font-semibold text-white tabular-nums">
          1 ETH = {ethRate.toLocaleString('fr-FR')} €
        </span>
        <span className="text-emerald-400 font-medium">0 % intérêt</span>
      </Link>

      <span className="text-white/15 select-none">|</span>
    </div>
  );

  return (
    <div
      className="bg-[#0B0B0B] text-white border-b border-white/10 h-8 relative flex items-center overflow-hidden select-none z-50"
      aria-label="Cours en direct Tesla TSLA et SpaceX"
    >
      <div className="va-ticker-wrap flex-1 overflow-hidden h-full flex items-center">
        <div className="va-ticker-track items-center">
          {renderCycle('c1')}
          {renderCycle('c2')}
        </div>
      </div>

      {/* Stationary Right Live Action Anchor (Desktop) */}
      <div className="hidden md:flex items-center shrink-0 h-full bg-gradient-to-l from-[#0B0B0B] via-[#0B0B0B] to-transparent pl-6 pr-4 z-10 border-l border-white/10">
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/90 hover:text-white transition-colors whitespace-nowrap"
        >
          <Activity className={`w-3 h-3 ${tslaUp ? 'text-emerald-400' : 'text-[#E82127]'}`} />
          <span>Analyse en direct</span>
          <ArrowUpRight className="w-3 h-3 text-white/60" />
        </button>
      </div>
    </div>
  );
}
