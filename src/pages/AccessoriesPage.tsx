import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Lock, Maximize2, Package, Search, ShoppingBag, X } from 'lucide-react';
import type { AccessoryItem } from '../../shared/types';
import { SmartHorizontalRail } from '../components/SmartHorizontalRail';
import { VehicleImage } from '../components/VehicleImage';
import { usePlatform } from '../context/PlatformContext';
import { convertEurCents, formatMoneyCents } from '../utils/format';

export function AccessoriesPage() {
  const { currency, language, t, user, cartVehicle, addAccessoryToCart } = usePlatform();
  const [searchParams] = useSearchParams();
  const [categories, setCategories] = useState<{ code: string; label: string }[]>([]);
  const [accessories, setAccessories] = useState<AccessoryItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') ?? 'all');
  const [selectedModel, setSelectedModel] = useState(cartVehicle?.configuration.modelId ?? 'all');
  const [query, setQuery] = useState('');
  const [cardPhotoIdx, setCardPhotoIdx] = useState<Record<string, number>>({});
  const [lightboxItem, setLightboxItem] = useState<{ acc: AccessoryItem; gallery: string[]; index: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const cat = searchParams.get('category');
    setSelectedCategory(cat || 'all');
  }, [searchParams]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedCategory !== 'all') params.set('category', selectedCategory);
    if (selectedModel !== 'all') params.set('modelId', selectedModel);
    if (query.trim()) params.set('q', query.trim());

    setLoading(true);
    fetch(`/api/v1/accessories?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setCategories(d.categories ?? []);
        setAccessories(d.accessories ?? []);
      })
      .finally(() => setLoading(false));
  }, [selectedCategory, selectedModel, query]);

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-black/10">
        <div>
          <p className="text-xs text-[#8A8A8A]">{t('accessories.kicker')}</p>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">{t('accessories.title')}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8A8A8A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('accessories.search')}
              className="pl-9 pr-3 py-2 text-xs border border-black/15 rounded-md w-56"
            />
          </div>

          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            aria-label="Filtrer par modèle"
            className="px-3 py-2 text-xs border border-black/15 rounded-md bg-white"
          >
            <option value="all">{t('accessories.all_models')}</option>
            <option value="model-3">Model 3</option>
            <option value="model-y">Model Y</option>
            <option value="model-s">Model S</option>
            <option value="model-x">Model X</option>
            <option value="roadster">Roadster</option>
          </select>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
            selectedCategory === 'all' ? 'bg-[#111111] text-white' : 'bg-[#F4F4F4] text-[#8A8A8A] hover:text-[#111111]'
          }`}
        >
          {t('accessories.all_categories')}
        </button>
        {categories.map((cat) => (
          <button
            key={cat.code}
            type="button"
            onClick={() => setSelectedCategory(cat.code)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              selectedCategory === cat.code
                ? 'bg-[#111111] text-white'
                : 'bg-[#F4F4F4] text-[#8A8A8A] hover:text-[#111111]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 bg-[#F4F4F4] rounded-lg animate-pulse" />
          ))}
        </div>
      ) : accessories.length === 0 ? (
        <p className="py-12 text-center text-sm text-[#8A8A8A]">{t('accessories.empty')}</p>
      ) : (
        <SmartHorizontalRail
          itemCount={accessories.length}
          desktopGridClassName="md:grid-cols-2 lg:grid-cols-3 md:gap-6"
          ariaLabel={t('accessories.title')}
        >
          {accessories.map((acc) => {
            const gallery = Array.from(new Set([acc.imageUrl, ...(acc.galleryUrls ?? [])].filter(Boolean) as string[]));
            const activeIdx = cardPhotoIdx[acc.id] ?? 0;
            const displayedUrl = gallery[activeIdx] ?? acc.imageUrl;

            return (
              <article
                key={acc.id}
                className="w-[84vw] max-w-[340px] shrink-0 snap-start md:w-auto md:max-w-none border border-black/10 rounded-lg overflow-hidden bg-white flex flex-col justify-between"
              >
                <div>
                  {displayedUrl ? (
                    <div className="relative bg-[#F4F4F4]">
                      <div className="aspect-[4/3] overflow-hidden relative group">
                        <VehicleImage src={displayedUrl} alt={acc.name} className="w-full h-full object-cover" />
                        {gallery.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setCardPhotoIdx((prev) => ({
                                  ...prev,
                                  [acc.id]: (activeIdx - 1 + gallery.length) % gallery.length,
                                }))
                              }
                              aria-label="Image précédente"
                              className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white inline-flex items-center justify-center absolute left-2.5 top-1/2 -translate-y-1/2 transition-colors"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCardPhotoIdx((prev) => ({
                                  ...prev,
                                  [acc.id]: (activeIdx + 1) % gallery.length,
                                }))
                              }
                              aria-label="Image suivante"
                              className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white inline-flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 transition-colors"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setLightboxItem({ acc, gallery, index: activeIdx })}
                          aria-label={`Agrandir ${acc.name}`}
                          className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded bg-black/65 hover:bg-black/85 text-white text-[11px] font-medium transition-colors"
                        >
                          <Maximize2 className="w-3 h-3" />
                          <span>{gallery.length > 1 ? `${activeIdx + 1}/${gallery.length}` : 'Zoom'}</span>
                        </button>
                      </div>

                      {gallery.length > 1 && (
                        <div className="grid grid-cols-3 gap-1 p-1.5 bg-[#F4F4F4] border-t border-black/5">
                          {gallery.map((gUrl, gIdx) => (
                            <button
                              key={gUrl}
                              type="button"
                              onClick={() => setCardPhotoIdx((prev) => ({ ...prev, [acc.id]: gIdx }))}
                              aria-label={`${acc.name} vue ${gIdx + 1}`}
                              className={`aspect-[16/10] rounded-sm overflow-hidden border transition-opacity ${
                                gIdx === activeIdx
                                  ? 'border-[#E82127] opacity-100'
                                  : 'border-transparent opacity-65 hover:opacity-100'
                              }`}
                            >
                              <VehicleImage src={gUrl} alt={`${acc.name} miniature ${gIdx + 1}`} className="w-full h-full object-cover" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="aspect-[4/3] bg-[#1C1C1C] text-white p-6 flex flex-col justify-between">
                      <div className="flex items-center justify-between text-xs text-[#8A8A8A] font-mono">
                        <span>{acc.sku}</span>
                        <span>Stock : {acc.stockCount}</span>
                      </div>
                      <div className="my-auto flex items-center gap-3">
                        <Package className="w-7 h-7 text-[#E82127] shrink-0" strokeWidth={1.5} />
                        <p className="font-display text-base font-semibold leading-snug">{acc.name}</p>
                      </div>
                      <p className="text-[11px] text-white/70">{acc.materials} · {acc.dimensions}</p>
                    </div>
                  )}

                  <div className="p-5 space-y-2">
                    <p className="text-xs text-[#8A8A8A]">
                      {acc.categoryLabel} · {acc.sku}
                    </p>
                    <h2 className="font-display text-base font-bold">{acc.name}</h2>
                    <p className="text-xs text-[#8A8A8A] leading-relaxed">{acc.description}</p>
                    {acc.highlights && acc.highlights.length > 0 && (
                      <ul className="pt-1.5 space-y-1 text-[11px] text-[#111111]/85 font-mono">
                        {acc.highlights.map((line) => (
                          <li key={line}>· {line}</li>
                        ))}
                      </ul>
                    )}
                    <p className="text-[11px] text-[#8A8A8A] pt-1">
                      {acc.warrantySummary} · {acc.returnPolicy}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-black/10 flex items-center justify-between">
                  <div>
                    <p className="font-mono text-base font-bold tabular-nums">
                      {formatMoneyCents(convertEurCents(acc.priceCents, currency), currency, language)}
                    </p>
                    <p className="text-[11px] text-[#8A8A8A]">
                      {acc.shippingFeeCents === 0
                        ? t('accessories.shipping_free')
                        : `${t('accessories.shipping')} : ${formatMoneyCents(convertEurCents(acc.shippingFeeCents, currency), currency, language)}`}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={acc.stockCount === 0}
                    onClick={() => addAccessoryToCart(acc)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] disabled:opacity-40"
                  >
                    {user ? <ShoppingBag className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>{user ? t('accessories.add') : t('nav.login')}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </SmartHorizontalRail>
      )}

      {/* Lightbox Modal for Accessory Gallery */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4 md:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={`Galerie ${lightboxItem.acc.name}`}
        >
          <button
            type="button"
            onClick={() => setLightboxItem(null)}
            aria-label="Fermer la galerie"
            className="self-end mb-3 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="relative max-w-4xl w-full aspect-[4/3] bg-black rounded-lg overflow-hidden">
            <img
              src={lightboxItem.gallery[lightboxItem.index]}
              alt={lightboxItem.acc.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
            {lightboxItem.gallery.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxItem((prev) =>
                      prev ? { ...prev, index: (prev.index - 1 + prev.gallery.length) % prev.gallery.length } : null,
                    )
                  }
                  aria-label="Image précédente"
                  className="w-10 h-10 rounded-full bg-black/65 hover:bg-black text-white inline-flex items-center justify-center absolute left-4 top-1/2 -translate-y-1/2"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxItem((prev) =>
                      prev ? { ...prev, index: (prev.index + 1) % prev.gallery.length } : null,
                    )
                  }
                  aria-label="Image suivante"
                  className="w-10 h-10 rounded-full bg-black/65 hover:bg-black text-white inline-flex items-center justify-center absolute right-4 top-1/2 -translate-y-1/2"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
          <p className="mt-3 text-xs text-white/80 font-mono">
            {lightboxItem.acc.name} · Vue {lightboxItem.index + 1} / {lightboxItem.gallery.length}
          </p>
        </div>
      )}
    </div>
  );
}
