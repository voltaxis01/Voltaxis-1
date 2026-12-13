import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, ShieldCheck, TrendingUp, Wallet } from 'lucide-react';
import type { VehicleModel } from '../../shared/types';
import { AgentChatButton } from '../components/AgentChatButton';
import { SmartHorizontalRail } from '../components/SmartHorizontalRail';
import { VehicleImage } from '../components/VehicleImage';
import { usePlatform } from '../context/PlatformContext';
import { convertEurCents, formatCommercialStatus, formatMoneyCents } from '../utils/format';

interface HeroSlide {
  id: string;
  modelSlug: string;
  configModelId: string;
  kicker: string;
  title: string;
  subtitle: string;
  specLine: string;
  imageUrl: string;
  imageAlt: string;
  ctaLabel: string;
  secondaryLabel: string;
  tabLabel: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'slide-model-y',
    modelSlug: 'model-y',
    configModelId: 'model-y',
    kicker: 'Nouvelle Génération Juniper · Gigafactory Berlin',
    title: 'Tesla Model Y « Juniper »',
    subtitle: 'SUV familial restylé à bandeau lumineux intégral, double vitrage acoustique 360° et écran arrière passagers.',
    specLine: 'Dès 36 990 € TTC (ou 33 390 € après reprise & CEE) · Jusqu’à 622 km WLTP · Livraison 2–3 sem.',
    imageUrl: '/assets/aistudio/Homepage-Card-Model-Y-Desktop-EMEA_37397de3.jpg',
    imageAlt: 'Tesla Model Y Juniper Quicksilver sortie usine sans plaque',
    ctaLabel: 'Configurer Model Y',
    secondaryLabel: 'Voir la fiche',
    tabLabel: '01 · Model Y Juniper',
  },
  {
    id: 'slide-model-3',
    modelSlug: 'model-3',
    configModelId: 'model-3',
    kicker: 'Berline Highland Ultra Rouge · Efficience Europe',
    title: 'Tesla Model 3 Highland',
    subtitle: 'Aérodynamisme pur, 702 km d’autonomie WLTP en Grande Autonomie et accélération 3,1 s en version Performance.',
    specLine: 'Dès 36 990 € TTC (ou 33 590 € après reprise & CEE) · 572 à 702 km WLTP · Charge 250 kW',
    imageUrl: '/assets/aistudio/Homepage-Promo-Model-3-EMEA-LHD-Desktop_51d52efc.jpg',
    imageAlt: 'Tesla Model 3 Highland Ultra Rouge sortie usine sans plaque',
    ctaLabel: 'Configurer Model 3',
    secondaryLabel: 'Voir la fiche',
    tabLabel: '02 · Model 3 Ultra Rouge',
  },
  {
    id: 'slide-roadster',
    modelSlug: 'roadster',
    configModelId: 'roadster',
    kicker: 'Hypercar Électrique · Ingénierie SpaceX',
    title: 'Tesla Roadster',
    subtitle: 'Châssis carbone-titane, effet de sol actif et propulseurs à gaz froid SpaceX. Réservation prioritaire ouverte.',
    specLine: '0 à 100 km/h < 1,6 s (< 0,9 s Pack SpaceX) · > 400 km/h · Acompte réservation 45 000 €',
    imageUrl: '/assets/aistudio/Homepage-Vehicle-Card-Roadster-Desktop_a80b004a.jpg',
    imageAlt: 'Tesla Roadster nouvelle génération Pack SpaceX',
    ctaLabel: 'Réserver le Roadster',
    secondaryLabel: 'Découvrir la fiche',
    tabLabel: '03 · Tesla Roadster',
  },
];

const TRACK_SLIDES: HeroSlide[] = [
  HERO_SLIDES[HERO_SLIDES.length - 1],
  ...HERO_SLIDES,
  HERO_SLIDES[0],
];

const TRACK_TRANSLATE_CLASSES = [
  'translate-x-0',
  '-translate-x-full',
  '-translate-x-[200%]',
  '-translate-x-[300%]',
  '-translate-x-[400%]',
] as const;

export function HomePage() {
  const { currency, language, t } = usePlatform();
  const [vehicles, setVehicles] = useState<VehicleModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [trackIdx, setTrackIdx] = useState(1);
  const [transitionEnabled, setTransitionEnabled] = useState(true);
  const [carouselPaused, setCarouselPaused] = useState(false);

  const activeSlideIdx =
    trackIdx === 0
      ? HERO_SLIDES.length - 1
      : trackIdx === HERO_SLIDES.length + 1
        ? 0
        : trackIdx - 1;

  useEffect(() => {
    fetch('/api/v1/vehicles')
      .then((r) => r.json())
      .then((d) => setVehicles(d.vehicles ?? []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (carouselPaused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setTransitionEnabled(true);
      setTrackIdx((prev) => (prev >= HERO_SLIDES.length + 1 ? HERO_SLIDES.length + 1 : prev + 1));
    }, 6000);
    return () => window.clearInterval(timer);
  }, [carouselPaused]);

  useEffect(() => {
    if (trackIdx !== 0 && trackIdx !== HERO_SLIDES.length + 1) return;
    const snapTimer = window.setTimeout(() => {
      setTransitionEnabled(false);
      setTrackIdx(trackIdx === 0 ? HERO_SLIDES.length : 1);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setTransitionEnabled(true);
        });
      });
    }, 720);
    return () => window.clearTimeout(snapTimer);
  }, [trackIdx]);

  function nextSlide() {
    setTransitionEnabled(true);
    setTrackIdx((prev) => (prev >= HERO_SLIDES.length + 1 ? HERO_SLIDES.length + 1 : prev + 1));
  }

  function prevSlide() {
    setTransitionEnabled(true);
    setTrackIdx((prev) => (prev <= 0 ? 0 : prev - 1));
  }

  function goToSlide(idx: number) {
    setTransitionEnabled(true);
    setTrackIdx(idx + 1);
  }

  const activeSlide = HERO_SLIDES[activeSlideIdx] ?? HERO_SLIDES[0];
  const featuredVehicles = vehicles.slice(0, 6);
  const translateClass = TRACK_TRANSLATE_CLASSES[trackIdx] ?? '-translate-x-full';

  return (
    <div>
      {/* Hero Section — Continuous Horizontal 3-Slide Factory Vehicle Carousel (Zero Black Flash) */}
      <section
        className="relative w-full h-[78vh] min-h-[560px] max-h-[820px] overflow-hidden bg-neutral-100"
        onMouseEnter={() => setCarouselPaused(true)}
        onMouseLeave={() => setCarouselPaused(false)}
        aria-roledescription="carousel"
        aria-label="Sélection des véhicules phares Tesla"
      >
        <div
          className={`flex w-full h-full will-change-transform ${
            transitionEnabled ? 'transition-transform duration-700 ease-out' : 'transition-none'
          } ${translateClass}`}
        >
          {TRACK_SLIDES.map((slide, idx) => (
            <div key={`${slide.id}-${idx}`} className="w-full h-full shrink-0 relative">
              <img
                src={slide.imageUrl}
                alt={slide.imageAlt}
                referrerPolicy="no-referrer"
                loading="eager"
                decoding="sync"
                className="w-full h-full object-cover object-center select-none"
              />
            </div>
          ))}
        </div>

        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent z-[1] pointer-events-none" />

        {/* Left / Right Slide Arrows */}
        <button
          type="button"
          onClick={prevSlide}
          aria-label="Véhicule précédent"
          className="hidden md:inline-flex items-center justify-center w-11 h-11 rounded-full bg-black/40 hover:bg-black/70 text-white border border-white/20 backdrop-blur-sm transition-colors absolute left-5 top-1/2 -translate-y-1/2 z-10"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={nextSlide}
          aria-label="Véhicule suivant"
          className="hidden md:inline-flex items-center justify-center w-11 h-11 rounded-full bg-black/40 hover:bg-black/70 text-white border border-white/20 backdrop-blur-sm transition-colors absolute right-5 top-1/2 -translate-y-1/2 z-10"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        {/* Foreground Content & Slide Tabs */}
        <div className="absolute inset-0 max-w-[1440px] mx-auto px-6 flex flex-col justify-end pb-10 md:pb-14 text-white z-[2]">
          <div className="max-w-3xl">
            <p className="text-xs font-medium tracking-wide text-white/80 mb-2">
              {activeSlide.kicker}
            </p>
            <h1 className="font-display text-[clamp(2.25rem,4.2vw,3.75rem)] font-bold leading-[1.06] tracking-tight text-balance">
              {activeSlide.title}
            </h1>
            <p className="mt-3 text-sm md:text-base text-white/90 max-w-2xl leading-relaxed">
              {activeSlide.subtitle}
            </p>
            <p className="mt-2 font-mono text-xs text-white/80 tabular-nums">
              {activeSlide.specLine}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3.5">
            <Link
              to={`/configurateur?model=${activeSlide.configModelId}`}
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#E82127] text-white text-sm font-semibold rounded-md hover:bg-[#c81b20] transition-colors whitespace-nowrap"
            >
              <span>{activeSlide.ctaLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to={`/vehicules/${activeSlide.modelSlug}`}
              className="inline-flex items-center px-6 py-3.5 bg-white/12 backdrop-blur text-white text-sm font-medium rounded-md border border-white/25 hover:bg-white/20 transition-colors whitespace-nowrap"
            >
              {activeSlide.secondaryLabel}
            </Link>
            <Link
              to="/vehicules"
              className="inline-flex items-center px-4 py-3 text-xs font-medium text-white/80 hover:text-white underline underline-offset-4 whitespace-nowrap"
            >
              {t('hero.cta_catalog')}
            </Link>
          </div>

          {/* Minimalist Interactive Model Switcher Strip */}
          <div className="mt-8 pt-4 border-t border-white/15 grid grid-cols-3 gap-3 max-w-2xl">
            {HERO_SLIDES.map((slide, idx) => {
              const isActive = idx === activeSlideIdx;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => goToSlide(idx)}
                  className={`text-left pt-2 border-t-2 transition-colors ${
                    isActive
                      ? 'border-[#E82127] text-white'
                      : 'border-white/25 text-white/60 hover:text-white/90 hover:border-white/60'
                  }`}
                >
                  <span className="block font-mono text-[11px] font-semibold truncate">
                    {slide.tabLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Key Operational Guarantees Strip */}
      <section className="border-b border-black/10 bg-[#F4F4F4]">
        <div className="max-w-[1440px] mx-auto px-6 py-6 md:py-8 text-sm">
          <SmartHorizontalRail
            itemCount={3}
            desktopGridClassName="md:grid-cols-3 md:gap-6"
            autoPlayIntervalMs={3800}
            ariaLabel="Garanties et suivi VoltAxis"
          >
            <div className="w-[82vw] max-w-[330px] shrink-0 snap-start bg-white/80 border border-black/10 rounded-lg p-4 md:bg-transparent md:border-0 md:rounded-none md:p-0 md:w-auto md:max-w-none flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#111111] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{t('guarantee.1.title')}</p>
                <p className="text-xs text-[#8A8A8A] mt-1">
                  {t('guarantee.1.desc')}
                </p>
              </div>
            </div>
            <div className="w-[82vw] max-w-[330px] shrink-0 snap-start bg-white/80 border border-black/10 rounded-lg p-4 md:bg-transparent md:border-0 md:rounded-none md:p-0 md:w-auto md:max-w-none flex items-start gap-3">
              <Wallet className="w-5 h-5 text-[#111111] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{t('guarantee.2.title')}</p>
                <p className="text-xs text-[#8A8A8A] mt-1">
                  {t('guarantee.2.desc')}
                </p>
              </div>
            </div>
            <div className="w-[82vw] max-w-[330px] shrink-0 snap-start bg-white/80 border border-black/10 rounded-lg p-4 md:bg-transparent md:border-0 md:rounded-none md:p-0 md:w-auto md:max-w-none flex items-start gap-3">
              <TrendingUp className="w-5 h-5 text-[#111111] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{t('guarantee.3.title')}</p>
                <p className="text-xs text-[#8A8A8A] mt-1">
                  {t('guarantee.3.desc')}
                </p>
              </div>
            </div>
          </SmartHorizontalRail>
        </div>
      </section>

      {/* Featured Vehicles Grid */}
      <section className="max-w-[1440px] mx-auto px-6 py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-medium text-[#8A8A8A] mb-1">{t('home.catalog_kicker')}</p>
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight">
              {t('home.catalog_title')}
            </h2>
          </div>
          <Link to="/vehicules" className="text-sm font-medium text-[#111111] hover:text-[#E82127] inline-flex items-center gap-1.5">
            <span>{t('home.catalog_all')}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-80 bg-[#F4F4F4] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : (
          <SmartHorizontalRail
            itemCount={featuredVehicles.length}
            desktopGridClassName="md:grid-cols-2 lg:grid-cols-3 md:gap-8"
            ariaLabel={t('home.catalog_title')}
          >
            {featuredVehicles.map((v) => {
              const entryVariant = v.variants[0];
              const priceCents = entryVariant?.basePriceCents ?? 0;
              const viewCount = v.galleryUrls?.length ?? 1;
              return (
                <article
                  key={v.id}
                  className="w-[84vw] max-w-[340px] shrink-0 snap-start md:w-auto md:max-w-none group border border-black/10 rounded-lg overflow-hidden bg-white hover:-translate-y-0.5 transition-transform duration-200 flex flex-col"
                >
                  <Link to={`/vehicules/${v.slug}`} className="block aspect-[4/3] bg-[#F4F4F4] overflow-hidden">
                    <VehicleImage
                      src={v.imageUrl}
                      alt={v.modelName}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  </Link>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#8A8A8A]">
                        {v.year} · {v.condition === 'used' ? t('home.used') : t('home.new')} · {formatCommercialStatus(v.commercialStatus, language)}
                        {viewCount > 1 ? ` · ${viewCount} vues` : ''}
                      </p>
                      <h3 className="font-display text-lg font-semibold mt-1">
                        <Link to={`/vehicules/${v.slug}`} className="hover:text-[#E82127] transition-colors">
                          {v.modelName}
                        </Link>
                      </h3>
                      <p className="text-xs text-[#8A8A8A] mt-1 line-clamp-2">{v.summary}</p>
                    </div>
                    <div className="pt-3 border-t border-black/10 flex items-center justify-between gap-2">
                      <div>
                        <span className="block text-[11px] text-[#8A8A8A] tabular-nums">
                          {entryVariant ? `${entryVariant.wltpRangeKm} km WLTP` : 'WLTP'}
                        </span>
                        <span className="font-mono text-sm font-semibold tabular-nums">
                          {priceCents > 0
                            ? `${t('home.from')} ${formatMoneyCents(convertEurCents(priceCents, currency), currency, language)}`
                            : t('home.unlisted')}
                        </span>
                      </div>
                      <AgentChatButton vehicle={v} variant="compact" />
                    </div>
                  </div>
                </article>
              );
            })}
          </SmartHorizontalRail>
        )}
      </section>

      {/* Dual Ecosystem Highlight: Acquisition & Investment */}
      <section className="bg-[#111111] text-white">
        <div className="max-w-[1440px] mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="border border-white/15 rounded-lg p-8 bg-[#1C1C1C] flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs text-[#8A8A8A]">{t('home.acq_kicker')}</p>
              <h3 className="font-display text-2xl font-bold mt-2">
                {t('home.acq_title')}
              </h3>
              <p className="text-sm text-white/75 mt-3 leading-relaxed">
                {t('home.acq_desc')}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/acquisition"
                className="px-5 py-2.5 bg-white text-[#111111] text-xs font-semibold rounded-md hover:bg-white/90 transition-colors"
              >
                {t('home.acq_btn')}
              </Link>
              <Link
                to="/accessoires"
                className="px-5 py-2.5 border border-white/25 text-white text-xs font-medium rounded-md hover:bg-white/10 transition-colors"
              >
                {t('home.acc_btn')}
              </Link>
            </div>
          </div>

          <div className="border border-white/15 rounded-lg p-8 bg-[#1C1C1C] flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs text-[#8A8A8A]">{t('home.inv_kicker')}</p>
              <h3 className="font-display text-2xl font-bold mt-2">
                {t('home.inv_title')}
              </h3>
              <p className="text-sm text-white/75 mt-3 leading-relaxed">
                {t('home.inv_desc')}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/investissement"
                className="px-5 py-2.5 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] transition-colors"
              >
                {t('home.inv_btn')}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
