import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, ShoppingBag, X, Trash2, Plus, Minus, ArrowRight, Lock, Home } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { convertEurCents, formatMoneyCents } from '../utils/format';
import { CONTINENT_LANGUAGES, SUPPORTED_CURRENCIES } from '../utils/i18n';
import type { LanguageCode } from '../../shared/types';
import { AiDrawer } from './AiDrawer';
import { CookieConsent } from './CookieConsent';
import { AnimatedTrendSparkline, LiveMarketTickerBar, LivePulseDot } from './LiveMarketVisuals';

type MegaMenuKey = 'vehicles' | 'accessories' | 'charging' | null;

const VEHICLE_MEGA_ITEMS = [
  {
    name: 'Model 3',
    imageUrl: '/assets/aistudio/Homepage-Promo-Model-3-EMEA-LHD-Desktop_51d52efc.jpg',
    discoverTo: '/vehicules/model-3',
    actionLabel: 'Commander',
    actionTo: '/configurateur?model=model-3',
    fit: 'object-cover',
  },
  {
    name: 'Model Y',
    imageUrl: '/assets/aistudio/Homepage-Card-Model-Y-Desktop-EMEA_37397de3.jpg',
    discoverTo: '/vehicules/model-y',
    actionLabel: 'Commander',
    actionTo: '/configurateur?model=model-y',
    fit: 'object-cover',
  },
  {
    name: 'Cybertruck',
    imageUrl: '/src/assets/images/tesla_cybertruck_1796912213801.jpg',
    discoverTo: '/vehicules/cybertruck',
    actionLabel: null,
    actionTo: null,
    fit: 'object-cover',
  },
  {
    name: 'Roadster',
    imageUrl: '/assets/aistudio/Homepage-Vehicle-Card-Roadster-Desktop_a80b004a.jpg',
    discoverTo: '/vehicules/roadster',
    actionLabel: 'Réserver',
    actionTo: '/configurateur?model=roadster',
    fit: 'object-cover',
  },
  {
    name: 'Model S',
    imageUrl: '/src/assets/images/tesla_model_s_plaid_1796912214273.jpg',
    discoverTo: '/vehicules/model-s',
    actionLabel: 'Commander',
    actionTo: '/configurateur?model=model-s',
    fit: 'object-cover',
  },
  {
    name: 'Model X',
    imageUrl: '/src/assets/images/tesla_model_x_1796912212842.jpg',
    discoverTo: '/vehicules/model-x',
    actionLabel: 'Commander',
    actionTo: '/configurateur?model=model-x',
    fit: 'object-cover',
  },
  {
    name: 'Véhicules disponibles',
    imageUrl: '/assets/aistudio/Homepage-Card-Vehicle-CPO-Desktop_377f7d73.jpg',
    discoverLabel: 'Neuves',
    discoverTo: '/vehicules?condition=new',
    actionLabel: 'Occasion Certifiée',
    actionTo: '/vehicules?condition=used',
    fit: 'object-cover',
  },
];

const VEHICLE_SIDE_LINKS = [
  { label: 'Comparateur véhicules', to: '/comparateur' },
  { label: 'MY TESLA PLAN', to: '/acquisition' },
  { label: 'Import États-Unis & Europe', to: '/acquisition#import' },
  { label: 'Actualités Tesla US & FR', to: '/actualites' },
  { label: 'Assistance & Essais', to: '/assistance' },
];

const ACCESSORY_MEGA_ITEMS = [
  {
    name: 'Powerwall 3',
    imageUrl: '/assets/aistudio/Homepage-Card-Powerwall-Desktop_bf6feac8.jpg',
    discoverTo: '/recharge#energie',
    actionLabel: 'Shop',
    actionTo: '/accessoires?category=energy_storage',
  },
  {
    name: 'Megapack',
    imageUrl: '/assets/aistudio/Homepage-Card-Megapack-Desktop-v2_4094425c.jpg',
    discoverTo: '/recharge#energie',
    actionLabel: 'Shop',
    actionTo: '/accessoires?category=energy_storage',
  },
  {
    name: 'FSD Supervisée',
    imageUrl: '/assets/aistudio/FSD-Ride-Along-Tile-Desktop_ab543759.jpg',
    discoverTo: '/accessoires?category=software_tech',
    actionLabel: 'Shop',
    actionTo: '/accessoires?category=software_tech',
  },
  {
    name: 'Tapis toutes saisons',
    imageUrl: '/src/assets/images/tesla_allweather_mats_1796924492144.jpg',
    discoverTo: '/accessoires?category=mats_liners',
    actionLabel: null,
    actionTo: null,
  },
  {
    name: 'Barres de toit Model Y',
    imageUrl: '/src/assets/images/tesla_roof_rack_1796924493413.jpg',
    discoverTo: '/accessoires?category=transport_racks',
    actionLabel: null,
    actionTo: null,
  },
  {
    name: 'Roues Hiver Photon 18"',
    imageUrl: '/src/assets/images/tesla_winter_wheel_1796924506049.jpg',
    discoverTo: '/accessoires?category=wheels_tires',
    actionLabel: null,
    actionTo: null,
  },
];

const ACCESSORY_SIDE_LINKS = [
  { label: 'Batteries & Stockage Énergie', to: '/accessoires?category=energy_storage' },
  { label: 'Conduite Autonome (FSD)', to: '/accessoires?category=software_tech' },
  { label: 'Bornes & Câbles Recharge', to: '/accessoires?category=charging' },
  { label: 'Protection & Rangement', to: '/accessoires?category=interior_protection' },
  { label: 'Tout le catalogue Shop', to: '/accessoires' },
];

const CHARGING_MEGA_ITEMS = [
  {
    name: 'Recharge',
    imageUrl: '/src/assets/images/charging_port_closeup_1797065744200.jpg',
    discoverTo: '/recharge',
    actionLabel: null,
    actionTo: null,
  },
  {
    name: 'Recharge à domicile',
    imageUrl: '/src/assets/images/wall_connector_cutout_1797065743580.jpg',
    discoverTo: '/recharge#domicile',
    actionLabel: 'Shop',
    actionTo: '/accessoires?category=charging',
  },
  {
    name: 'Superchargeur',
    imageUrl: '/src/assets/images/supercharger_v4_cutout_1797065745055.jpg',
    discoverTo: '/recharge#superchargeur',
    actionLabel: 'Recherchez',
    actionTo: '/recharge#reseau',
  },
  {
    name: 'Superchargeur en marque blanche',
    imageUrl: '/src/assets/images/supercharger_whitelabel_cutout_1797065744931.jpg',
    discoverTo: '/recharge#marque-blanche',
    actionLabel: 'Commander',
    actionTo: '/recharge#marque-blanche',
  },
];

const CHARGING_SIDE_LINKS = [
  { label: 'Priorité États-Unis · NACS (J3400)', to: '/recharge?market=US' },
  { label: 'Réseau France & Europe · CCS2', to: '/recharge?market=FR' },
  { label: 'Powerwall 3 & Megapack Énergie', to: '/recharge#energie' },
  { label: 'Simulateur coût & durée', to: '/recharge#reseau' },
];

export function Layout({ children }: { children: ReactNode }) {
  const {
    language,
    setLanguage,
    currency,
    setCurrency,
    isAutoLocale,
    resetToAutoLocale,
    t,
    user,
    cartVehicle,
    setCartVehicle,
    cartAccessories,
    updateAccessoryQty,
    cartCount,
    isCartOpen,
    setCartOpen,
    siteSettings,
    toast,
    openConsentModal,
    setChatOpen,
    liveMarkets,
  } = usePlatform();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeMegaMenu, setActiveMegaMenu] = useState<MegaMenuKey>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const tslaUp = liveMarkets.tslaLiveChangePct >= 0;

  // Close mega-menu cleanly on navigation or Escape key
  useEffect(() => {
    setActiveMegaMenu(null);
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!activeMegaMenu) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setActiveMegaMenu(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMegaMenu]);

  const navItems: { to: string; label: string; megaKey?: MegaMenuKey }[] = [
    { to: '/vehicules', label: t('nav.vehicles'), megaKey: 'vehicles' },
    { to: '/configurateur', label: t('nav.configurator') },
    { to: '/recharge', label: t('nav.charging'), megaKey: 'charging' },
    { to: '/accessoires', label: t('nav.accessories'), megaKey: 'accessories' },
    { to: '/acquisition', label: t('nav.acquisition') },
    { to: '/investissement', label: t('nav.investment') },
  ];

  const vehicleEurCents = cartVehicle?.quote.totalEurCents ?? 0;
  const accessoriesEurCents = cartAccessories.reduce(
    (sum, l) => sum + l.accessory.priceCents * l.quantity + l.accessory.shippingFeeCents,
    0,
  );
  const totalEurCents = vehicleEurCents + accessoriesEurCents;

  function handleProceedToOrderPage() {
    if (!user) {
      setCartOpen(false);
      navigate('/compte?redirect=/commande');
      return;
    }
    setCartOpen(false);
    navigate('/commande');
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111111]">
      {/* Live Market Ticker Above Header + Strict 3-zone Top Bar Contract + Hover Mega-Menus */}
      <div
        className="sticky top-0 z-40"
        onMouseLeave={() => setActiveMegaMenu(null)}
      >
        <LiveMarketTickerBar />
        <header className="bg-white/95 backdrop-blur border-b border-black/10 relative">
          <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <Link
              to="/"
              onMouseEnter={() => setActiveMegaMenu(null)}
              className="font-display text-xl font-bold tracking-tight text-[#111111] whitespace-nowrap shrink-0"
            >
              VoltAxis
            </Link>

            <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#111111]/75">
              <Link
                to="/"
                onMouseEnter={() => setActiveMegaMenu(null)}
                aria-label={t('nav.home')}
                title={t('nav.home')}
                className={`inline-flex items-center justify-center py-1 border-b-2 transition-colors shrink-0 ${
                  location.pathname === '/' && !activeMegaMenu
                    ? 'text-[#111111] border-[#E82127]'
                    : 'border-transparent hover:text-[#111111] hover:border-black/25'
                }`}
              >
                <Home className="w-4 h-4" />
              </Link>
              {navItems.map((item) => {
                const active = location.pathname.startsWith(item.to) || activeMegaMenu === item.megaKey;
                const isInvestment = item.to === '/investissement';

                if (isInvestment) {
                  return (
                    <div
                      key={item.to}
                      onMouseEnter={() => setActiveMegaMenu(null)}
                      className="relative group inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Link
                        to={item.to}
                        className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                          active
                            ? 'text-[#111111] border-[#E82127]'
                            : 'border-transparent hover:text-[#111111] hover:border-black/25'
                        }`}
                      >
                        <span>{item.label}</span>
                        <AnimatedTrendSparkline
                          points={liveMarkets.tslaPoints}
                          isPositive={tslaUp}
                          width={34}
                          height={14}
                          showLeadDot={false}
                        />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setChatOpen(true)}
                        aria-label="Ouvrir l’analyse boursière en direct"
                        title={`Direct TSLA $${liveMarkets.tslaLivePrice.toFixed(2)} (${tslaUp ? '+' : ''}${liveMarkets.tslaLiveChangePct.toFixed(2)}%)`}
                        className="inline-flex items-center justify-center w-5 h-5 rounded-full hover:bg-black/5 transition-colors shrink-0"
                      >
                        <LivePulseDot isPositive={tslaUp} size="sm" />
                      </button>

                      {/* Clean hover preview of live TSLA & SpaceX quotes */}
                      <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-0 top-full pt-2 z-50">
                        <div className="bg-[#111111] text-white border border-white/15 rounded-md shadow-xl px-3 py-2 text-[11px] whitespace-nowrap space-y-1">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-white/65">TSLA</span>
                            <span className="font-mono font-semibold tabular-nums">
                              ${liveMarkets.tslaLivePrice.toFixed(2)}{' '}
                              <span className={tslaUp ? 'text-emerald-400' : 'text-[#FF5A5F]'}>
                                ({tslaUp ? '+' : ''}{liveMarkets.tslaLiveChangePct.toFixed(2)}%)
                              </span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-1">
                            <span className="text-white/65">SPCX</span>
                            <span className="font-mono font-semibold tabular-nums">
                              ${liveMarkets.spcxLivePrice.toFixed(2)}{' '}
                              <span className={liveMarkets.spcxTrendPct >= 0 ? 'text-emerald-400' : 'text-[#FF5A5F]'}>
                                ({liveMarkets.spcxTrendPct >= 0 ? '+' : ''}{liveMarkets.spcxTrendPct.toFixed(2)}%)
                              </span>
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onMouseEnter={() => setActiveMegaMenu(item.megaKey ?? null)}
                    onFocus={() => {
                      if (item.megaKey) setActiveMegaMenu(item.megaKey);
                    }}
                    className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                      active
                        ? 'text-[#111111] border-[#E82127]'
                        : 'border-transparent hover:text-[#111111] hover:border-black/25'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div
              className="flex items-center gap-3 shrink-0"
              onMouseEnter={() => setActiveMegaMenu(null)}
            >
              {user && cartCount > 0 && (
                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  aria-label="Ouvrir le panier"
                  className="relative inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#111111] bg-[#F4F4F4] rounded-md hover:bg-black/10 transition-colors whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span className="tabular-nums">{cartCount}</span>
                </button>
              )}

              <Link
                to="/compte"
                className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-[#111111] rounded-md hover:bg-[#1C1C1C] transition-colors whitespace-nowrap shrink-0"
              >
                {user ? t('nav.account') : t('nav.login')}
              </Link>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Menu navigation"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-md hover:bg-[#F4F4F4]"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Desktop Visual Mega-Menus (Vehicles / Accessories / Charging) */}
          {activeMegaMenu && (
            <div className="hidden lg:block absolute left-0 right-0 top-full bg-white border-b border-black/10 shadow-2xl z-50">
              <div className="max-w-[1440px] mx-auto px-10 py-9">
                {activeMegaMenu === 'vehicles' && (
                  <div className="grid grid-cols-12 gap-8 items-start">
                    <div className="col-span-9 grid grid-cols-4 gap-x-6 gap-y-7">
                      {VEHICLE_MEGA_ITEMS.map((v) => (
                        <div key={v.name} className="text-center space-y-2.5 group">
                          <Link
                            to={v.discoverTo}
                            className="block aspect-[16/10] w-full rounded-md overflow-hidden bg-[#F4F4F4]"
                          >
                            <img
                              src={v.imageUrl}
                              alt={v.name}
                              referrerPolicy="no-referrer"
                              className={`w-full h-full ${v.fit} group-hover:scale-[1.03] transition-transform duration-200`}
                            />
                          </Link>
                          <p className="font-display text-sm font-semibold text-[#111111]">{v.name}</p>
                          <div className="flex items-center justify-center gap-4 text-xs text-[#6B7280]">
                            <Link
                              to={v.discoverTo}
                              className="underline underline-offset-4 hover:text-[#111111] whitespace-nowrap"
                            >
                              {v.discoverLabel ?? 'Découvrir'}
                            </Link>
                            {v.actionLabel && v.actionTo && (
                              <Link
                                to={v.actionTo}
                                className="underline underline-offset-4 hover:text-[#111111] whitespace-nowrap"
                              >
                                {v.actionLabel}
                              </Link>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="col-span-3 border-l border-black/10 pl-8 py-2 space-y-3 text-sm font-medium text-[#111111]/85">
                      {VEHICLE_SIDE_LINKS.map((l) => (
                        <Link
                          key={l.label}
                          to={l.to}
                          className="block hover:text-[#111111] hover:underline underline-offset-4 transition-colors"
                        >
                          {l.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {activeMegaMenu === 'accessories' && (
                  <div className="grid grid-cols-12 gap-8 items-start">
                    <div className="col-span-9 grid grid-cols-3 gap-x-6 gap-y-6">
                      {ACCESSORY_MEGA_ITEMS.map((acc) => (
                        <div key={acc.name} className="text-center space-y-2 group">
                          <Link
                            to={acc.discoverTo}
                            className="block aspect-[16/10] w-full rounded-md overflow-hidden bg-[#F4F4F4]"
                          >
                            <img
                              src={acc.imageUrl}
                              alt={acc.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                            />
                          </Link>
                          <p className="font-display text-sm font-semibold text-[#111111]">{acc.name}</p>
                          <div className="flex items-center justify-center gap-4 text-xs text-[#6B7280]">
                            <Link
                              to={acc.discoverTo}
                              className="underline underline-offset-4 hover:text-[#111111] whitespace-nowrap"
                            >
                              Découvrir
                            </Link>
                            {acc.actionLabel && acc.actionTo && (
                              <Link
                                to={acc.actionTo}
                                className="underline underline-offset-4 hover:text-[#111111] whitespace-nowrap"
                              >
                                {acc.actionLabel}
                              </Link>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="col-span-3 border-l border-black/10 pl-8 py-2 space-y-3 text-sm font-medium text-[#111111]/85">
                      {ACCESSORY_SIDE_LINKS.map((l) => (
                        <Link
                          key={l.label}
                          to={l.to}
                          className="block hover:text-[#111111] hover:underline underline-offset-4 transition-colors"
                        >
                          {l.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {activeMegaMenu === 'charging' && (
                  <div className="grid grid-cols-12 gap-8 items-start">
                    <div className="col-span-9 grid grid-cols-4 gap-x-6 gap-y-6">
                      {CHARGING_MEGA_ITEMS.map((chg) => (
                        <div key={chg.name} className="text-center space-y-2.5 group">
                          <Link
                            to={chg.discoverTo}
                            className="block aspect-[4/3] w-full rounded-md overflow-hidden bg-white"
                          >
                            <img
                              src={chg.imageUrl}
                              alt={chg.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-200"
                            />
                          </Link>
                          <p className="font-display text-sm font-semibold text-[#111111] leading-snug">{chg.name}</p>
                          <div className="flex items-center justify-center gap-4 text-xs text-[#6B7280]">
                            <Link
                              to={chg.discoverTo}
                              className="underline underline-offset-4 hover:text-[#111111] whitespace-nowrap"
                            >
                              Découvrir
                            </Link>
                            {chg.actionLabel && chg.actionTo && (
                              <Link
                                to={chg.actionTo}
                                className="underline underline-offset-4 hover:text-[#111111] whitespace-nowrap"
                              >
                                {chg.actionLabel}
                              </Link>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="col-span-3 border-l border-black/10 pl-8 py-2 space-y-3 text-sm font-medium text-[#111111]/85">
                      {CHARGING_SIDE_LINKS.map((l) => (
                        <Link
                          key={l.label}
                          to={l.to}
                          className="block hover:text-[#111111] hover:underline underline-offset-4 transition-colors"
                        >
                          {l.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {mobileMenuOpen && (
            <div className="lg:hidden border-t border-black/10 bg-white px-6 py-4 space-y-3">
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 py-2 text-sm font-medium text-[#111111]"
              >
                <Home className="w-4 h-4" />
                <span>{t('nav.home')}</span>
              </Link>
              {navItems.map((item) => {
                const isInvestment = item.to === '/investissement';
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between py-2 text-sm font-medium text-[#111111]"
                  >
                    <span>{item.label}</span>
                    {isInvestment && (
                      <span className="inline-flex items-center gap-2">
                        <AnimatedTrendSparkline
                          points={liveMarkets.tslaPoints}
                          isPositive={tslaUp}
                          width={38}
                          height={14}
                          showLeadDot={false}
                        />
                        <LivePulseDot isPositive={tslaUp} size="sm" />
                      </span>
                    )}
                  </Link>
                );
              })}
              <div className="pt-2 border-t border-black/10 flex flex-wrap gap-4 text-sm">
                <Link to="/comparateur" onClick={() => setMobileMenuOpen(false)} className="text-[#8A8A8A] hover:text-[#111111]">
                  {t('nav.comparator')}
                </Link>
                <Link to="/actualites" onClick={() => setMobileMenuOpen(false)} className="text-[#8A8A8A] hover:text-[#111111]">
                  {t('footer.news')}
                </Link>
                <Link to="/assistance" onClick={() => setMobileMenuOpen(false)} className="text-[#8A8A8A] hover:text-[#111111]">
                  {t('nav.support')}
                </Link>
                <Link to="/mentions-legales" onClick={() => setMobileMenuOpen(false)} className="text-[#8A8A8A] hover:text-[#111111]">
                  {t('footer.legal')}
                </Link>
                <Link to="/compte" onClick={() => setMobileMenuOpen(false)} className="font-semibold text-[#111111]">
                  {user ? t('nav.account') : t('nav.login')}
                </Link>
              </div>
              <div className="pt-2 border-t border-black/10">
                <select
                  aria-label="Choisir la langue par continent"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className="w-full px-3 py-2 bg-[#F4F4F4] border border-black/15 rounded-md text-xs font-medium text-[#111111]"
                >
                  {CONTINENT_LANGUAGES.map((group) => (
                    <optgroup key={group.continent} label={`${group.continent} (3)`}>
                      {group.languages.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.short} · {l.label} ({l.region})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>
          )}
        </header>
      </div>

      <main className="flex-1">{children}</main>

      {/* Slide-Over Cart & Sandbox Checkout Drawer */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
          <div className="w-full max-w-md bg-white h-full flex flex-col justify-between p-6 overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-black/10">
                <h2 className="font-display text-lg font-semibold">
                  {t('cart.title')} ({currency})
                </h2>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  aria-label="Fermer le panier"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-md hover:bg-[#F4F4F4]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {cartCount === 0 ? (
                <p className="py-12 text-sm text-[#8A8A8A] text-center">{t('cart.empty')}</p>
              ) : (
                <div className="divide-y divide-black/10 mt-2">
                  {cartVehicle && (
                    <div className="py-4 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold">
                          {cartVehicle.quote.modelName} — {cartVehicle.quote.variantName}
                        </p>
                        <p className="text-xs text-[#8A8A8A] mt-0.5">
                          {cartVehicle.quote.quoteNumber}
                        </p>
                        <p className="font-mono text-sm font-semibold mt-2 tabular-nums">
                          {formatMoneyCents(convertEurCents(cartVehicle.quote.totalEurCents, currency), currency, language)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCartVehicle(null)}
                        aria-label="Retirer le véhicule"
                        className="p-2 text-[#8A8A8A] hover:text-[#DC2626]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {cartAccessories.map((line) => (
                    <div key={line.accessory.id} className="py-4 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium">{line.accessory.name}</p>
                        <p className="text-xs text-[#8A8A8A] mt-0.5">
                          {line.accessory.sku} · Port{' '}
                          {line.accessory.shippingFeeCents === 0
                            ? 'offert'
                            : formatMoneyCents(line.accessory.shippingFeeCents, 'EUR')}
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => updateAccessoryQty(line.accessory.id, line.quantity - 1)}
                            className="w-7 h-7 inline-flex items-center justify-center border border-black/15 rounded"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono text-xs tabular-nums w-5 text-center">{line.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateAccessoryQty(line.accessory.id, line.quantity + 1)}
                            className="w-7 h-7 inline-flex items-center justify-center border border-black/15 rounded"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <p className="font-mono text-sm font-semibold tabular-nums">
                        {formatMoneyCents(
                          convertEurCents(
                            line.accessory.priceCents * line.quantity + line.accessory.shippingFeeCents,
                            currency,
                          ),
                          currency,
                          language,
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cartCount > 0 && (
              <div className="pt-4 border-t border-black/10 space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#8A8A8A]">{t('cart.total')}</span>
                  <span className="font-mono text-base font-bold tabular-nums">
                    {formatMoneyCents(convertEurCents(totalEurCents, currency), currency, language)}
                  </span>
                </div>

                <p className="text-xs text-[#8A8A8A] leading-relaxed">
                  {t('cart.crypto_note')}
                </p>

                <button
                  type="button"
                  onClick={handleProceedToOrderPage}
                  className="w-full py-3 px-4 bg-[#E82127] text-white text-sm font-semibold rounded-md hover:bg-[#c81b20] transition-colors inline-flex items-center justify-center gap-2"
                >
                  <span>{t('cart.checkout')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer: centered & horizontal links on mobile, original 3-column grid on desktop */}
      <footer className="border-t border-black/10 bg-[#F4F4F4] text-[#111111]">
        <div className="max-w-[1440px] mx-auto px-6 pt-8 pb-6 md:py-10 flex flex-col items-center text-center gap-6 md:grid md:grid-cols-3 md:gap-8 md:items-start md:text-left text-sm">
          {/* Brand & Contact */}
          <div className="space-y-2 max-w-2xl md:max-w-none">
            <p className="font-display text-lg font-bold">{siteSettings.brandName}</p>
            <p className="text-xs text-[#8A8A8A] leading-relaxed">
              {siteSettings.legalNotice}
            </p>
            <p className="text-xs text-[#111111]/75 font-mono">
              {siteSettings.contactEmail} · WhatsApp : {siteSettings.whatsappNumber}
            </p>
          </div>

          {/* Platform Navigation Links (horizontal centered on mobile, vertical column on desktop) */}
          <div className="w-full max-w-4xl md:max-w-none space-y-2.5 md:space-y-2 text-xs">
            <p className="font-semibold text-[#111111]">{t('footer.platform')}</p>
            <nav
              aria-label={t('footer.platform')}
              className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 md:flex-col md:items-start md:justify-start md:gap-1.5"
            >
              <Link to="/" className="inline-flex items-center gap-1.5 text-[#8A8A8A] hover:text-[#111111] whitespace-nowrap">
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>{t('nav.home')}</span>
              </Link>
              <Link to="/comparateur" className="text-[#8A8A8A] hover:text-[#111111] whitespace-nowrap">{t('footer.comparator')}</Link>
              <Link to="/recharge" className="text-[#8A8A8A] hover:text-[#111111] whitespace-nowrap">{t('nav.charging')} &amp; Énergie</Link>
              <Link to="/acquisition" className="text-[#8A8A8A] hover:text-[#111111] whitespace-nowrap">{t('footer.acquisition')}</Link>
              <Link to="/investissement" className="text-[#8A8A8A] hover:text-[#111111] whitespace-nowrap">{t('footer.investment')}</Link>
              <Link to="/actualites" className="text-[#8A8A8A] hover:text-[#111111] whitespace-nowrap">{t('footer.news')}</Link>
              <Link to="/assistance" className="text-[#8A8A8A] hover:text-[#111111] whitespace-nowrap">{t('footer.support')}</Link>
            </nav>
          </div>

          {/* Governance, Language/Currency & Legal Links */}
          <div className="w-full max-w-4xl md:max-w-none space-y-3 md:space-y-2 text-xs flex flex-col items-center md:items-start">
            <p className="font-semibold text-[#111111]">{t('footer.governance')}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 md:flex-col md:items-start md:gap-2 md:w-full">
              <div className="w-60 md:w-full md:max-w-xs">
                <label htmlFor="footer-lang-select" className="sr-only">
                  Langues par continent (3 par continent)
                </label>
                <select
                  id="footer-lang-select"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className="w-full px-2.5 py-1.5 rounded border border-black/15 bg-white text-[#111111] text-[11px] font-medium focus:outline-none focus:border-black"
                >
                  {CONTINENT_LANGUAGES.map((group) => (
                    <optgroup key={group.continent} label={`${group.continent} (3)`}>
                      {group.languages.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.short} · {l.label} — {l.region}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-1.5">
                {SUPPORTED_CURRENCIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    className={`px-2 py-1 rounded border text-[11px] font-mono ${
                      currency === c
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-white text-[#111111] border-black/15 hover:border-black/40'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            {isAutoLocale ? (
              <p className="text-[11px] text-[#8A8A8A] md:text-left">{t('footer.auto_detected')} ({language.toUpperCase()} · {currency})</p>
            ) : (
              <button
                type="button"
                onClick={resetToAutoLocale}
                className="text-center md:text-left text-[11px] text-[#8A8A8A] hover:text-[#111111] underline"
              >
                {t('footer.reset_auto')}
              </button>
            )}
            <nav
              aria-label={t('footer.governance')}
              className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 pt-1 md:flex-col md:items-start md:justify-start md:gap-1.5"
            >
              <Link to="/mentions-legales" className="text-[#8A8A8A] hover:text-[#111111] whitespace-nowrap">
                {t('footer.legal')}
              </Link>
              <Link to="/confidentialite" className="text-[#8A8A8A] hover:text-[#111111] whitespace-nowrap">
                {t('footer.privacy')}
              </Link>
              <Link to="/mentions-legales#droits-rgpd" className="text-[#8A8A8A] hover:text-[#111111] whitespace-nowrap">
                {t('footer.rights')}
              </Link>
              <button
                type="button"
                onClick={openConsentModal}
                className="text-[#8A8A8A] hover:text-[#111111] underline whitespace-nowrap"
              >
                {t('footer.cookies')}
              </button>
            </nav>
          </div>
        </div>
        <div className="max-w-[1440px] mx-auto px-6 py-3 border-t border-black/10 flex flex-wrap items-center justify-center gap-x-6 gap-y-1.5 text-center md:justify-between md:text-left text-xs text-[#8A8A8A]">
          <span>© 2026 {siteSettings.brandName} · États-Unis &amp; France</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
            <Lock className="w-3.5 h-3.5 text-[#16A34A]" />
            <span>Paiement sécurisé via Crypto.</span>
          </span>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-6 z-50 bg-[#111111] text-white text-xs font-medium px-4 py-3 rounded-md shadow-lg max-w-sm"
        >
          {toast}
        </div>
      )}

      <AiDrawer />
      <CookieConsent />
    </div>
  );
}
