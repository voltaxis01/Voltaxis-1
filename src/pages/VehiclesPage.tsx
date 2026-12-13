import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Scale } from 'lucide-react';
import type { VehicleModel } from '../../shared/types';
import { AgentChatButton } from '../components/AgentChatButton';
import { SmartHorizontalRail } from '../components/SmartHorizontalRail';
import { VehicleImage } from '../components/VehicleImage';
import { usePlatform } from '../context/PlatformContext';
import { convertEurCents, formatCommercialStatus, formatMoneyCents } from '../utils/format';

export function VehiclesPage() {
  const { currency, language, t, compareSlugs, toggleCompareSlug } = usePlatform();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramCond = searchParams.get('condition');
  const [vehicles, setVehicles] = useState<VehicleModel[]>([]);
  const [filter, setFilter] = useState<'all' | 'new' | 'used'>(
    paramCond === 'new' || paramCond === 'used' ? paramCond : 'all',
  );
  const [cardPhotoIdx, setCardPhotoIdx] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const c = searchParams.get('condition');
    if (c === 'new' || c === 'used') {
      setFilter(c);
    } else if (!c) {
      setFilter('all');
    }
  }, [searchParams]);

  useEffect(() => {
    fetch('/api/v1/vehicles')
      .then((r) => r.json())
      .then((d) => setVehicles(d.vehicles ?? []))
      .finally(() => setLoading(false));
  }, []);

  const filtered = vehicles.filter((v) => (filter === 'all' ? true : v.condition === filter));

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-black/10">
        <div>
          <p className="text-xs text-[#8A8A8A]">{t('vehicles.kicker')}</p>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">
            {t('vehicles.title')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F4F4F4] rounded-md">
            {[
              { id: 'all', label: t('vehicles.all') },
              { id: 'new', label: t('vehicles.new') },
              { id: 'used', label: t('vehicles.used') },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  const next = tab.id as 'all' | 'new' | 'used';
                  setFilter(next);
                  if (next === 'all') {
                    setSearchParams({}, { replace: true });
                  } else {
                    setSearchParams({ condition: next }, { replace: true });
                  }
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  filter === tab.id ? 'bg-white text-[#111111] shadow-sm' : 'text-[#8A8A8A] hover:text-[#111111]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Link
            to="/comparateur"
            className="inline-flex items-center gap-2 px-4 py-2 border border-black/15 rounded-md text-xs font-semibold hover:bg-[#F4F4F4]"
          >
            <Scale className="w-4 h-4" />
            <span className="tabular-nums">{t('vehicles.compare')} ({compareSlugs.length})</span>
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mt-10">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-96 bg-[#F4F4F4] rounded-lg animate-pulse" />
          ))}
        </div>
      ) : (
        <SmartHorizontalRail
          itemCount={filtered.length}
          desktopGridClassName="md:grid-cols-2 lg:grid-cols-3 md:gap-8"
          className="mt-10"
          ariaLabel={t('vehicles.title')}
        >
          {filtered.map((v) => {
            const minPrice = v.variants[0]?.basePriceCents ?? 0;
            const maxRange = Math.max(...v.variants.map((vr) => vr.wltpRangeKm));
            const isSelectedForCompare = compareSlugs.includes(v.slug);
            const isAvailable = v.commercialStatus !== 'unavailable' && v.commercialStatus !== 'retired';
            const gallery = Array.from(new Set([v.imageUrl, ...(v.galleryUrls ?? [])].filter(Boolean)));
            const activeIdx = cardPhotoIdx[v.id] ?? 0;
            const displayedImg = gallery[activeIdx] ?? v.imageUrl;

            return (
              <article
                key={v.id}
                className="w-[84vw] max-w-[340px] shrink-0 snap-start md:w-auto md:max-w-none border border-black/10 rounded-lg overflow-hidden bg-white flex flex-col justify-between"
              >
                <div>
                  <div className="relative bg-[#F4F4F4]">
                    <Link to={`/vehicules/${v.slug}`} className="block aspect-[4/3] overflow-hidden">
                      <VehicleImage src={displayedImg} alt={v.modelName} className="w-full h-full object-cover" />
                    </Link>
                    {gallery.length > 1 && (
                      <div className="grid grid-cols-4 gap-1 p-1.5 bg-[#F4F4F4] border-t border-black/5">
                        {gallery.slice(0, 4).map((gUrl, gIdx) => (
                          <button
                            key={gUrl}
                            type="button"
                            onClick={() => setCardPhotoIdx((prev) => ({ ...prev, [v.id]: gIdx }))}
                            aria-label={`${v.modelName} vue ${gIdx + 1}`}
                            className={`aspect-[16/10] rounded-sm overflow-hidden border transition-opacity ${
                              gIdx === activeIdx
                                ? 'border-[#E82127] opacity-100'
                                : 'border-transparent opacity-65 hover:opacity-100'
                            }`}
                          >
                            <VehicleImage src={gUrl} alt={`${v.modelName} vignette ${gIdx + 1}`} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-6">
                    <p className="text-xs text-[#8A8A8A]">
                      {v.generation} · {v.year} · {formatCommercialStatus(v.commercialStatus, language)}
                    </p>
                    <h2 className="font-display text-xl font-bold mt-1">
                      <Link to={`/vehicules/${v.slug}`} className="hover:text-[#E82127] transition-colors">
                        {v.modelName}
                      </Link>
                    </h2>
                    <p className="text-xs text-[#8A8A8A] mt-2 leading-relaxed">{v.summary}</p>
                    {v.promoNote && (
                      <p className="text-[11px] font-medium text-[#111111] mt-2">{v.promoNote}</p>
                    )}

                    <div className="mt-4 pt-4 border-t border-black/10 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <p className="text-[#8A8A8A]">{t('vehicles.max_range')}</p>
                        <p className="font-mono font-semibold tabular-nums mt-0.5">{maxRange} km</p>
                      </div>
                      <div>
                        <p className="text-[#8A8A8A]">{t('vehicles.zero_hundred')}</p>
                        <p className="font-mono font-semibold tabular-nums mt-0.5">
                          {Math.min(...v.variants.map((vr) => vr.acceleration0100Sec))} s
                        </p>
                      </div>
                      <div>
                        <p className="text-[#8A8A8A]">{t('vehicles.from')}</p>
                        <p className="font-mono font-semibold tabular-nums mt-0.5">
                          {minPrice > 0
                            ? formatMoneyCents(convertEurCents(minPrice, currency), currency, language)
                            : 'N/A'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-6 pb-6 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Link
                      to={`/vehicules/${v.slug}`}
                      className="px-3.5 py-2 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] whitespace-nowrap"
                    >
                      {t('vehicles.view')}
                    </Link>
                    {isAvailable && (
                      <Link
                        to={`/configurateur?model=${v.id}`}
                        className="px-3 py-2 border border-black/15 text-xs font-semibold rounded-md hover:bg-[#F4F4F4] inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <span>{t('vehicles.configure')}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <AgentChatButton vehicle={v} variant="icon" />
                    <button
                      type="button"
                      onClick={() => toggleCompareSlug(v.slug)}
                      className={`px-2.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                        isSelectedForCompare
                          ? 'border-[#E82127] text-[#E82127] bg-[#E82127]/5'
                          : 'border-black/15 text-[#8A8A8A] hover:text-[#111111]'
                      }`}
                    >
                      {isSelectedForCompare ? `✓ ${t('vehicles.compare')}` : `+ ${t('vehicles.compare')}`}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </SmartHorizontalRail>
      )}
    </div>
  );
}
