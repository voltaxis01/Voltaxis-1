import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BatteryCharging,
  Building2,
  CheckCircle2,
  Globe,
  Lock,
  MessageCircle,
  ShoppingBag,
  Zap,
} from 'lucide-react';
import type { AccessoryItem } from '../../shared/types';
import { AgentChatButton } from '../components/AgentChatButton';
import { SmartHorizontalRail } from '../components/SmartHorizontalRail';
import { VehicleImage } from '../components/VehicleImage';
import { usePlatform } from '../context/PlatformContext';
import { convertEurCents, formatMoneyCents } from '../utils/format';

type MarketFocus = 'US' | 'FR';

const SUPERCHARGER_HUBS: Record<
  MarketFocus,
  {
    regionLabel: string;
    standard: string;
    totalStalls: string;
    peakPower: string;
    offPeakRate: string;
    peakRate: string;
    unitLabel: string;
    hubs: { city: string; corridor: string; power: string; stalls: number; status: string }[];
  }
> = {
  US: {
    regionLabel: 'États-Unis — Réseau Principal Amérique du Nord (NACS · SAE J3400)',
    standard: 'NACS (SAE J3400)',
    totalStalls: '28 500+ Superchargeurs US',
    peakPower: '325 kW – 500 kW (V4)',
    offPeakRate: '$0.26 / kWh',
    peakRate: '$0.42 / kWh',
    unitLabel: 'miles',
    hubs: [
      { city: 'Austin — Giga Texas Supercharger', corridor: 'SH-130 · Texas', power: 'V4 · 325 kW', stalls: 48, status: 'Ouvert 24/7' },
      { city: 'Santa Monica & Kettleman City', corridor: 'I-5 / I-10 · Californie', power: 'V4 · Solaire + Megapack', stalls: 96, status: 'Ouvert 24/7' },
      { city: 'Barstow & Baker Corridor', corridor: 'I-15 Los Angeles – Las Vegas', power: 'V4 · 325 kW', stalls: 64, status: 'Ouvert 24/7' },
      { city: 'Miami & Orlando Turnpike', corridor: 'I-95 · Floride', power: 'V3 / V4 · 250–325 kW', stalls: 40, status: 'Ouvert 24/7' },
    ],
  },
  FR: {
    regionLabel: 'France & Europe — Second Réseau Prioritaire (CCS2)',
    standard: 'CCS Type 2 (Europe)',
    totalStalls: '1 900+ bornes en France · 16 000+ en Europe',
    peakPower: '250 kW (V3 / V4)',
    offPeakRate: '0,29 € / kWh',
    peakRate: '0,38 € / kWh',
    unitLabel: 'km',
    hubs: [
      { city: 'Aire de Beaune — Autoroute A6', corridor: 'Paris – Lyon (France)', power: 'V4 · 250 kW', stalls: 36, status: 'Ouvert 24/7' },
      { city: 'Paris Vélizy / Saint-Denis', corridor: 'Île-de-France', power: 'V4 · 250 kW', stalls: 28, status: 'Ouvert 24/7' },
      { city: 'Bordeaux Mérignac & Montauban', corridor: 'A10 / A62 · Sud-Ouest', power: 'V4 · 250 kW', stalls: 32, status: 'Ouvert 24/7' },
      { city: 'Marseille Cabriès & Nice Saint-Isidore', corridor: 'A7 / A8 · Méditerranée', power: 'V3 / V4 · 250 kW', stalls: 24, status: 'Ouvert 24/7' },
    ],
  },
};

export function ChargingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMarket = searchParams.get('market') === 'FR' ? 'FR' : 'US';
  const [marketFocus, setMarketFocus] = useState<MarketFocus>(initialMarket);
  const [accessories, setAccessories] = useState<AccessoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Interactive charging simulator state
  const [batterySizeKwh, setBatterySizeKwh] = useState(79);
  const [startSoc, setStartSoc] = useState(15);
  const [endSoc, setEndSoc] = useState(80);
  const [tariffMode, setTariffMode] = useState<'offpeak' | 'peak' | 'home'>('offpeak');

  // White-label B2B inquiry feedback
  const [b2bCompany, setB2bCompany] = useState('');
  const [b2bLocation, setB2bLocation] = useState<'US' | 'FR'>('US');
  const [b2bStalls, setB2bStalls] = useState('8 bornes V4 (1 MW)');
  const [b2bEmail, setB2bEmail] = useState('');
  const [b2bSubmitted, setB2bSubmitted] = useState(false);

  const { currency, language, user, addAccessoryToCart, siteSettings } = usePlatform();

  useEffect(() => {
    const paramMarket = searchParams.get('market');
    if (paramMarket === 'FR' || paramMarket === 'US') {
      setMarketFocus(paramMarket);
    }
  }, [searchParams]);

  useEffect(() => {
    setLoading(true);
    fetch('/api/v1/accessories')
      .then((r) => r.json())
      .then((d) => {
        const list = (d.accessories ?? []) as AccessoryItem[];
        setAccessories(
          list.filter((a) => a.category === 'charging' || a.category === 'energy_storage'),
        );
      })
      .finally(() => setLoading(false));
  }, []);

  const chargingProducts = useMemo(
    () => accessories.filter((a) => a.category === 'charging'),
    [accessories],
  );
  const energyProducts = useMemo(
    () => accessories.filter((a) => a.category === 'energy_storage'),
    [accessories],
  );

  const marketMeta = SUPERCHARGER_HUBS[marketFocus];

  const simResult = useMemo(() => {
    const addedKwh = Math.max(5, Math.round(((endSoc - startSoc) / 100) * batterySizeKwh));
    const avgKw = tariffMode === 'home' ? (marketFocus === 'US' ? 11.5 : 11) : 165;
    const minutes = Math.round((addedKwh / avgKw) * 60);
    const rate =
      marketFocus === 'US'
        ? tariffMode === 'home'
          ? 0.14
          : tariffMode === 'offpeak'
            ? 0.26
            : 0.42
        : tariffMode === 'home'
          ? 0.18
          : tariffMode === 'offpeak'
            ? 0.29
            : 0.38;
    const cost = addedKwh * rate;
    const gainedKm = Math.round((addedKwh / 0.155));
    const gainedMiles = Math.round(gainedKm * 0.621371);
    return {
      addedKwh,
      minutes,
      costFormatted:
        marketFocus === 'US' ? `$${cost.toFixed(2)}` : `${cost.toFixed(2).replace('.', ',')} €`,
      rangeLabel:
        marketFocus === 'US'
          ? `+${gainedMiles} miles (+${gainedKm} km)`
          : `+${gainedKm} km (+${gainedMiles} mi)`,
    };
  }, [batterySizeKwh, startSoc, endSoc, tariffMode, marketFocus]);

  function switchMarket(next: MarketFocus) {
    setMarketFocus(next);
    setSearchParams({ market: next }, { replace: true });
  }

  const whatsappB2bText = encodeURIComponent(
    `Bonjour, je souhaite un devis pour déployer des Superchargeurs en marque blanche (${b2bLocation === 'US' ? 'États-Unis' : 'France'}) — Configuration souhaitée : ${b2bStalls}.`,
  );
  const whatsappUrl = `https://wa.me/${siteSettings.whatsappNumber.replace(/[^\d]/g, '')}?text=${whatsappB2bText}`;

  return (
    <div className="bg-white text-[#111111]">
      {/* Hero Banner with Priority Toggle (États-Unis d'abord, France en second) */}
      <section id="ecosystem" className="bg-[#0B0C10] text-white border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-6 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex flex-wrap items-center gap-2 text-xs text-white/70">
              <span>Écosystème Recharge &amp; Énergie Tesla</span>
              <span aria-hidden="true">·</span>
              <span>Priorité États-Unis (NACS) &amp; France (CCS2)</span>
            </div>

            <h1 className="font-display text-3xl md:text-5xl font-bold tracking-tight leading-tight text-balance">
              Recharge à domicile, Superchargeurs V4 &amp; Stockage Énergie.
            </h1>

            <p className="text-sm md:text-base text-white/75 max-w-2xl leading-relaxed">
              Équipez votre garage aux États-Unis (NACS / SAE J3400) ou en France (Type 2 / CCS2) avec les bornes
              Wall Connector Gen 3, Powerwall 3, Megapack et l’infrastructure Superchargeur en marque blanche.
            </p>

            {/* Market Priority Segmented Toggle */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center p-1 bg-white/10 rounded-lg border border-white/15">
                <button
                  type="button"
                  onClick={() => switchMarket('US')}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    marketFocus === 'US'
                      ? 'bg-white text-[#111111]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  1. États-Unis (NACS · Prioritaire)
                </button>
                <button
                  type="button"
                  onClick={() => switchMarket('FR')}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    marketFocus === 'FR'
                      ? 'bg-white text-[#111111]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  2. France &amp; Europe (CCS2)
                </button>
              </div>
              <a
                href="#domicile"
                className="px-5 py-2.5 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] transition-colors whitespace-nowrap"
              >
                Commander matériel
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            <div className="bg-white rounded-lg p-3 overflow-hidden">
              <div className="aspect-[4/3] overflow-hidden">
                <VehicleImage
                  src="/src/assets/images/charging_port_closeup_1797065744200.jpg"
                  alt="Prise de recharge Tesla connectée"
                  className="w-full h-full object-contain"
                />
              </div>
              <p className="text-[11px] font-semibold text-[#111111] text-center pt-2">
                Connecteur &amp; Port de charge
              </p>
            </div>
            <div className="bg-white rounded-lg p-3 overflow-hidden">
              <div className="aspect-[4/3] overflow-hidden">
                <VehicleImage
                  src="/src/assets/images/supercharger_v4_cutout_1797065745055.jpg"
                  alt="Superchargeur V4 Tesla"
                  className="w-full h-full object-contain"
                />
              </div>
              <p className="text-[11px] font-semibold text-[#111111] text-center pt-2">
                Superchargeur V4 · 250–500 kW
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Active Region Highlights Strip */}
      <section className="border-b border-black/10 bg-[#F4F4F4]">
        <div className="max-w-[1440px] mx-auto px-6 py-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
          <div>
            <p className="text-[#8A8A8A]">Marché actif</p>
            <p className="font-display text-sm font-bold mt-0.5">{marketMeta.regionLabel}</p>
          </div>
          <div>
            <p className="text-[#8A8A8A]">Connecteur &amp; Norme</p>
            <p className="font-mono text-sm font-bold mt-0.5">{marketMeta.standard}</p>
          </div>
          <div>
            <p className="text-[#8A8A8A]">Réseau déployé</p>
            <p className="font-mono text-sm font-bold mt-0.5 tabular-nums">{marketMeta.totalStalls}</p>
          </div>
          <div>
            <p className="text-[#8A8A8A]">Puissance maximale crête</p>
            <p className="font-mono text-sm font-bold mt-0.5 tabular-nums">{marketMeta.peakPower}</p>
          </div>
        </div>
      </section>

      {/* Section 1: Vrais Produits Recharge à Domicile & Câbles */}
      <section id="domicile" className="max-w-[1440px] mx-auto px-6 py-14 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-black/10 pb-6">
          <div>
            <p className="text-xs text-[#8A8A8A]">
              01. Recharge à domicile &amp; Itinérance · Normes États-Unis (NACS) &amp; France (Type 2)
            </p>
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight mt-1">
              Bornes murales, connecteurs mobiles &amp; câbles officiels
            </h2>
          </div>
          <Link
            to="/accessoires?category=charging"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111111] hover:underline whitespace-nowrap"
          >
            <span>Voir toute la boutique Recharge</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-80 bg-[#F4F4F4] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : (
          <SmartHorizontalRail
            itemCount={chargingProducts.length}
            desktopGridClassName="md:grid-cols-2 lg:grid-cols-3 md:gap-6"
            ariaLabel="Bornes murales et câbles"
          >
            {chargingProducts.map((acc) => (
              <article
                key={acc.id}
                className="w-[84vw] max-w-[340px] shrink-0 snap-start md:w-auto md:max-w-none border border-black/10 rounded-lg bg-white overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow"
              >
                <div>
                  <div className="aspect-[4/3] bg-[#F8F8F8] p-4 flex items-center justify-center overflow-hidden">
                    <VehicleImage
                      src={acc.imageUrl ?? ''}
                      alt={acc.name}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="p-5 space-y-2.5">
                    <p className="text-xs text-[#8A8A8A] font-mono">{acc.sku}</p>
                    <h3 className="font-display text-base font-bold text-[#111111]">{acc.name}</h3>
                    <p className="text-xs text-[#8A8A8A] leading-relaxed">{acc.description}</p>
                    {acc.highlights && (
                      <ul className="space-y-1 pt-1 text-[11px] font-mono text-[#111111]/85">
                        {acc.highlights.map((h) => (
                          <li key={h}>· {h}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-black/10 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-base font-bold tabular-nums">
                      {formatMoneyCents(convertEurCents(acc.priceCents, currency), currency, language)}
                    </p>
                    <p className="text-[11px] text-[#8A8A8A]">
                      {acc.shippingFeeCents === 0 ? 'Livraison offerte US & FR' : acc.warrantySummary}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <AgentChatButton accessory={acc} variant="icon" />
                    <button
                      type="button"
                      onClick={() => addAccessoryToCart(acc)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] transition-colors whitespace-nowrap"
                    >
                      {user ? <ShoppingBag className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      <span>{user ? 'Ajouter au panier' : 'Connexion requise'}</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </SmartHorizontalRail>
        )}
      </section>

      {/* Section 2: Solutions Énergie Tesla (Powerwall 3 & Megapack) */}
      <section id="energie" className="bg-[#F4F4F4] border-y border-black/10">
        <div className="max-w-[1440px] mx-auto px-6 py-14 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-black/10 pb-6">
            <div>
              <p className="text-xs text-[#8A8A8A]">
                02. Énergie Tesla · Résidentiel &amp; Grands Projets (États-Unis &amp; France)
              </p>
              <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight mt-1">
                Powerwall 3 &amp; Megapack — Stockage autonome d’énergie
              </h2>
            </div>
            <Link
              to="/accessoires?category=energy_storage"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111111] hover:underline whitespace-nowrap"
            >
              <span>Voir les fiches techniques complètes</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <SmartHorizontalRail
            itemCount={energyProducts.length}
            desktopGridClassName="lg:grid-cols-2 md:gap-8"
            ariaLabel="Powerwall 3 & Megapack"
          >
            {energyProducts.map((item) => (
              <article
                key={item.id}
                className="w-[86vw] max-w-[360px] shrink-0 snap-start md:w-auto md:max-w-none bg-white border border-black/10 rounded-lg overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[16/9] bg-[#111111] overflow-hidden">
                    <VehicleImage
                      src={item.imageUrl ?? ''}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-6 space-y-3">
                    <div className="flex items-center justify-between text-xs text-[#8A8A8A] font-mono">
                      <span>{item.sku}</span>
                      <span>{item.dimensions}</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#111111]">{item.name}</h3>
                    <p className="text-xs md:text-sm text-[#111111]/75 leading-relaxed">{item.description}</p>
                    {item.highlights && (
                      <ul className="pt-2 space-y-1.5 text-xs font-mono text-[#111111]">
                        {item.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="px-6 pb-6 pt-4 border-t border-black/10 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] text-[#8A8A8A]">Tarif matériel estimatif</p>
                    <p className="font-mono text-lg font-bold tabular-nums">
                      {formatMoneyCents(convertEurCents(item.priceCents, currency), currency, language)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <AgentChatButton accessory={item} variant="icon" />
                    <button
                      type="button"
                      onClick={() => addAccessoryToCart(item)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] transition-colors whitespace-nowrap"
                    >
                      {user ? <BatteryCharging className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                      <span>{user ? 'Ajouter au panier' : 'Connexion requise'}</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </SmartHorizontalRail>
        </div>
      </section>

      {/* Section 3: Superchargeur V4 Network + Interactive Simulator */}
      <section id="superchargeur" className="max-w-[1440px] mx-auto px-6 py-14 space-y-10">
        <div id="reseau" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Supercharger Hubs US & France */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <p className="text-xs text-[#8A8A8A]">
                03. Réseau Superchargeur V3 &amp; V4 · Classement : États-Unis #1 · France #2
              </p>
              <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight mt-1">
                {marketFocus === 'US'
                  ? 'Corridors Superchargeurs États-Unis (NACS)'
                  : 'Corridors Superchargeurs France & Europe (CCS2)'}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => switchMarket('US')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                  marketFocus === 'US'
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-white text-[#111111] border-black/15 hover:border-black'
                }`}
              >
                États-Unis (NACS)
              </button>
              <button
                type="button"
                onClick={() => switchMarket('FR')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                  marketFocus === 'FR'
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-white text-[#111111] border-black/15 hover:border-black'
                }`}
              >
                France &amp; Europe (CCS2)
              </button>
            </div>

            <div className="border border-black/10 rounded-lg overflow-hidden bg-white divide-y divide-black/10">
              {marketMeta.hubs.map((hub) => (
                <div key={hub.city} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-display text-sm font-bold text-[#111111]">{hub.city}</p>
                    <p className="text-[#8A8A8A] mt-0.5">{hub.corridor}</p>
                  </div>
                  <div className="flex items-center gap-4 font-mono tabular-nums">
                    <span>{hub.power}</span>
                    <span>{hub.stalls} stalles</span>
                    <span className="text-[#16A34A] font-semibold">{hub.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Interactive Charging Cost & Speed Simulator */}
          <div className="lg:col-span-5 border border-black/10 rounded-lg p-6 bg-[#F4F4F4] space-y-5">
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-[#E82127]" />
              <h3 className="font-display text-lg font-bold">
                Simulateur de recharge ({marketFocus === 'US' ? 'États-Unis' : 'France'})
              </h3>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#8A8A8A]">Capacité batterie véhicule</span>
                  <span className="font-mono font-bold tabular-nums">{batterySizeKwh} kWh</span>
                </div>
                <select
                  value={batterySizeKwh}
                  onChange={(e) => setBatterySizeKwh(Number(e.target.value))}
                  aria-label="Sélectionner la batterie du véhicule"
                  className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs"
                >
                  <option value={60}>Model 3 / Model Y Propulsion (60 kWh)</option>
                  <option value={79}>Model 3 / Model Y Grande Autonomie (79 kWh)</option>
                  <option value={100}>Model S / Model X (100 kWh)</option>
                  <option value={123}>Cybertruck AWD / Beast (123 kWh)</option>
                  <option value={200}>Tesla Roadster (200 kWh)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-[#8A8A8A]">Départ</span>
                    <span className="font-mono font-bold tabular-nums">{startSoc}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={60}
                    step={5}
                    value={startSoc}
                    onChange={(e) => setStartSoc(Math.min(Number(e.target.value), endSoc - 10))}
                    className="w-full accent-[#111111]"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-[#8A8A8A]">Cible</span>
                    <span className="font-mono font-bold tabular-nums">{endSoc}%</span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    step={5}
                    value={endSoc}
                    onChange={(e) => setEndSoc(Math.max(Number(e.target.value), startSoc + 10))}
                    className="w-full accent-[#E82127]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setTariffMode('home')}
                  className={`py-2 px-2 rounded border text-center font-medium ${
                    tariffMode === 'home' ? 'bg-[#111111] text-white border-[#111111]' : 'bg-white border-black/15'
                  }`}
                >
                  Domicile
                </button>
                <button
                  type="button"
                  onClick={() => setTariffMode('offpeak')}
                  className={`py-2 px-2 rounded border text-center font-medium ${
                    tariffMode === 'offpeak' ? 'bg-[#111111] text-white border-[#111111]' : 'bg-white border-black/15'
                  }`}
                >
                  SC Creuses
                </button>
                <button
                  type="button"
                  onClick={() => setTariffMode('peak')}
                  className={`py-2 px-2 rounded border text-center font-medium ${
                    tariffMode === 'peak' ? 'bg-[#111111] text-white border-[#111111]' : 'bg-white border-black/15'
                  }`}
                >
                  SC Pleines
                </button>
              </div>
            </div>

            <div className="bg-white border border-black/10 rounded-md p-4 grid grid-cols-3 gap-3 text-center">
              <div>
                <p className="text-[11px] text-[#8A8A8A]">Durée estimée</p>
                <p className="font-mono text-base font-bold tabular-nums mt-0.5">
                  {simResult.minutes >= 60
                    ? `${Math.floor(simResult.minutes / 60)}h ${simResult.minutes % 60}m`
                    : `${simResult.minutes} min`}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#8A8A8A]">Coût estimatif</p>
                <p className="font-mono text-base font-bold tabular-nums mt-0.5 text-[#16A34A]">
                  {simResult.costFormatted}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#8A8A8A]">Autonomie gagnée</p>
                <p className="font-mono text-xs font-bold tabular-nums mt-1">{simResult.rangeLabel}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Superchargeur en Marque Blanche (Supercharger for Business) */}
      <section id="marque-blanche" className="border-t border-black/10 bg-white">
        <div className="max-w-[1440px] mx-auto px-6 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 bg-[#F8F8F8] border border-black/10 rounded-lg p-6">
            <div className="aspect-[4/3] overflow-hidden bg-white rounded">
              <VehicleImage
                src="/src/assets/images/supercharger_whitelabel_cutout_1797065744931.jpg"
                alt="Superchargeur en marque blanche"
                className="w-full h-full object-contain"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 text-xs text-[#8A8A8A]">
              <Building2 className="w-4 h-4 text-[#111111]" />
              <span>04. Supercharger for Business · États-Unis &amp; France</span>
            </div>
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight">
              Superchargeur en marque blanche pour entreprises et foncières
            </h2>
            <p className="text-sm text-[#111111]/80 leading-relaxed">
              Déployez vos propres stations de recharge ultra-rapide V4 (jusqu’à 325–500 kW) sous votre identité
              commerciale tout en profitant de l’ingénierie matérielle, de la télémétrie, de la gestion automatique de
              facturation et de la maintenance assurées par le réseau technique Tesla aux États-Unis comme en France.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-2">
              <div className="border border-black/10 rounded-md p-3.5 bg-[#F4F4F4]">
                <p className="font-semibold">Personnalisation totale</p>
                <p className="text-[#8A8A8A] mt-1">Châssis blanc épuré, couleur enseigne &amp; tarification libre par kWh.</p>
              </div>
              <div className="border border-black/10 rounded-md p-3.5 bg-[#F4F4F4]">
                <p className="font-semibold">Exploitation 99,95 %</p>
                <p className="text-[#8A8A8A] mt-1">Supervision à distance 24/7 et paiement sans contact + application.</p>
              </div>
              <div className="border border-black/10 rounded-md p-3.5 bg-[#F4F4F4]">
                <p className="font-semibold">Couplage Megapack</p>
                <p className="text-[#8A8A8A] mt-1">Lissage des pointes réseau pour hôtels, flottes &amp; centres commerciaux.</p>
              </div>
            </div>

            {b2bSubmitted ? (
              <div className="p-4 border border-[#16A34A]/30 bg-emerald-50 rounded-md text-xs space-y-1">
                <p className="font-semibold text-[#16A34A]">Demande d’étude Supercharger for Business enregistrée.</p>
                <p className="text-[#111111]/80">
                  Notre équipe ingénierie ({b2bLocation === 'US' ? 'Amérique du Nord' : 'France & Europe'}) vous contacte
                  sous 24 h ouvrées à {b2bEmail || 'votre adresse professionnelle'}.
                </p>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setB2bSubmitted(true);
                }}
                className="border border-black/10 rounded-lg p-5 bg-[#F4F4F4] space-y-3"
              >
                <p className="text-xs font-semibold">Demander une étude technique &amp; chiffrage marque blanche</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <input
                    type="text"
                    required
                    value={b2bCompany}
                    onChange={(e) => setB2bCompany(e.target.value)}
                    placeholder="Entreprise / Site (ex : Hôtel Austin / Retail Park)"
                    className="px-3 py-2 bg-white border border-black/15 rounded-md"
                  />
                  <input
                    type="email"
                    required
                    value={b2bEmail}
                    onChange={(e) => setB2bEmail(e.target.value)}
                    placeholder="E-mail professionnel"
                    className="px-3 py-2 bg-white border border-black/15 rounded-md"
                  />
                  <select
                    value={b2bLocation}
                    onChange={(e) => setB2bLocation(e.target.value as 'US' | 'FR')}
                    className="px-3 py-2 bg-white border border-black/15 rounded-md"
                  >
                    <option value="US">Zone prioritaire : États-Unis (NACS)</option>
                    <option value="FR">Zone secondaire : France &amp; Europe (CCS2)</option>
                  </select>
                  <select
                    value={b2bStalls}
                    onChange={(e) => setB2bStalls(e.target.value)}
                    className="px-3 py-2 bg-white border border-black/15 rounded-md"
                  >
                    <option value="4 bornes V4 (500 kW)">4 bornes V4 (500 kW)</option>
                    <option value="8 bornes V4 (1 MW)">8 bornes V4 (1 MW)</option>
                    <option value="16+ bornes V4 + Megapack">16+ bornes V4 + Megapack</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C]"
                  >
                    Commander / Demander un devis B2B
                  </button>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border border-black/15 text-xs font-semibold rounded-md hover:border-black"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#16A34A]" />
                    <span>Contacter via WhatsApp</span>
                  </a>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#8A8A8A]">
                    <Globe className="w-3.5 h-3.5" />
                    <span>Déploiement États-Unis &amp; France</span>
                  </span>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
