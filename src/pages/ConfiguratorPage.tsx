import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Lock, Printer, Save, Share2, ShoppingBag } from 'lucide-react';
import type {
  AccessoryItem,
  QuoteBreakdown,
  VehicleColor,
  VehicleInterior,
  VehicleModel,
  VehicleOption,
  VehicleWheel,
} from '../../shared/types';
import { VehicleImage } from '../components/VehicleImage';
import { usePlatform } from '../context/PlatformContext';
import { convertEurCents, formatMoneyCents } from '../utils/format';

interface ConfiguratorCatalog {
  models: VehicleModel[];
  colors: VehicleColor[];
  wheels: VehicleWheel[];
  interiors: VehicleInterior[];
  options: VehicleOption[];
  accessories: AccessoryItem[];
}

const STEPS = [
  '1. Modèle',
  '2. Version',
  '3. Couleur',
  '4. Jantes',
  '5. Intérieur',
  '6. Options',
  '7. Accessoires',
  '8. Récapitulatif',
  '9. Sauvegarde',
];

export function ConfiguratorPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { currency, user, accessToken, setCartVehicle, setCartOpen, requireAuthForAction, showToast } = usePlatform();

  const [catalog, setCatalog] = useState<ConfiguratorCatalog | null>(null);
  const [step, setStep] = useState(0);

  const [modelId, setModelId] = useState(searchParams.get('model') || 'model-3');
  const [variantId, setVariantId] = useState(searchParams.get('variant') || 'm3-lr-rwd');
  const [colorId, setColorId] = useState('pearl-white');
  const [wheelId, setWheelId] = useState('photon-18');
  const [interiorId, setInteriorId] = useState('all-black');
  const [optionIds, setOptionIds] = useState<string[]>([]);
  const [accessoryIds, setAccessoryIds] = useState<string[]>([]);
  const [configLabel, setConfigLabel] = useState('Ma Tesla France');

  const [validatedQuote, setValidatedQuote] = useState<QuoteBreakdown | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/v1/configurator/options')
      .then((r) => r.json())
      .then((d: ConfiguratorCatalog) => {
        setCatalog(d);
        const m = d.models.find((item) => item.id === modelId) ?? d.models[0];
        if (m) {
          setModelId(m.id);
          const v = m.variants.find((vr) => vr.id === variantId) ?? m.variants[0];
          if (v) setVariantId(v.id);
        }
      });
  }, []);

  const currentModel = useMemo(
    () => catalog?.models.find((m) => m.id === modelId) ?? null,
    [catalog, modelId],
  );
  const currentVariant = useMemo(
    () => currentModel?.variants.find((v) => v.id === variantId) ?? currentModel?.variants[0] ?? null,
    [currentModel, variantId],
  );

  // Compatibility filtering engine
  const compatibleColors = useMemo(
    () => catalog?.colors.filter((c) => c.compatibleModelIds.includes(modelId)) ?? [],
    [catalog, modelId],
  );
  const compatibleWheels = useMemo(
    () => catalog?.wheels.filter((w) => currentVariant && w.compatibleVariantIds.includes(currentVariant.id)) ?? [],
    [catalog, currentVariant],
  );
  const compatibleInteriors = useMemo(
    () => catalog?.interiors.filter((i) => i.compatibleModelIds.includes(modelId)) ?? [],
    [catalog, modelId],
  );
  const compatibleOptions = useMemo(
    () =>
      catalog?.options.filter((o) => {
        if (o.excludedModelIds?.includes(modelId)) return false;
        if (o.compatibleVariantIds && currentVariant && !o.compatibleVariantIds.includes(currentVariant.id)) return false;
        return true;
      }) ?? [],
    [catalog, modelId, currentVariant],
  );
  const compatibleAccessories = useMemo(
    () =>
      catalog?.accessories.filter(
        (a) => currentModel && a.compatibleModelIds.includes(currentModel.id) && a.compatibleYears.includes(currentModel.year),
      ) ?? [],
    [catalog, currentModel],
  );

  // Auto-correct selections when switching model/variant so incompatible options are never retained
  useEffect(() => {
    if (!currentModel || !currentVariant || !catalog) return;
    if (!compatibleColors.some((c) => c.id === colorId) && compatibleColors[0]) {
      setColorId(compatibleColors[0].id);
    }
    if (!compatibleWheels.some((w) => w.id === wheelId) && compatibleWheels[0]) {
      setWheelId(compatibleWheels[0].id);
    }
    if (!compatibleInteriors.some((i) => i.id === interiorId) && compatibleInteriors[0]) {
      setInteriorId(compatibleInteriors[0].id);
    }
    setOptionIds((prev) => prev.filter((id) => compatibleOptions.some((o) => o.id === id)));
    setAccessoryIds((prev) => prev.filter((id) => compatibleAccessories.some((a) => a.id === id)));
  }, [modelId, variantId, compatibleColors, compatibleWheels, compatibleInteriors, compatibleOptions, compatibleAccessories]);

  // Server-side validation & quote calculation
  useEffect(() => {
    if (!currentModel || !currentVariant) return;
    const payload = {
      modelId: currentModel.id,
      variantId: currentVariant.id,
      colorId,
      wheelId,
      interiorId,
      optionIds,
      accessoryIds,
      marketCode: 'FR',
      displayCurrency: currency,
    };
    fetch('/api/v1/quotes/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setValidationError(data.error || 'Configuration incompatible.');
          setValidatedQuote(null);
        } else {
          setValidationError(null);
          setValidatedQuote(data.quote);
        }
      })
      .catch(() => setValidationError('Impossible de mettre à jour le tarif pour le moment.'));
  }, [currentModel, currentVariant, colorId, wheelId, interiorId, optionIds, accessoryIds, currency]);

  if (!catalog || !currentModel || !currentVariant) {
    return <div className="max-w-[1440px] mx-auto px-6 py-16 text-sm text-[#8A8A8A]">Chargement du configurateur...</div>;
  }

  const activeColor = compatibleColors.find((c) => c.id === colorId);
  const activeWheel = compatibleWheels.find((w) => w.id === wheelId);
  const estimatedRangeKm = Math.max(currentVariant.wltpRangeKm + (activeWheel?.rangeImpactKm ?? 0), 0);

  function toggleOption(id: string) {
    setOptionIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleAccessory(id: string) {
    setAccessoryIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleSaveToSupabase() {
    if (!currentModel || !currentVariant) return;
    if (!user) {
      showToast('Connectez-vous à votre espace client pour sauvegarder votre configuration.');
      navigate('/compte');
      return;
    }
    setSaving(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const res = await fetch('/api/v1/configurations', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          label: configLabel,
          modelId: currentModel.id,
          variantId: currentVariant.id,
          colorId,
          wheelId,
          interiorId,
          optionIds,
          accessoryIds,
          marketCode: 'FR',
          displayCurrency: currency,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Échec de sauvegarde.');
      } else {
        showToast('Configuration sauvegardée dans votre espace client.');
      }
    } finally {
      setSaving(false);
    }
  }

  function handleAddConfigToCart() {
    if (
      !requireAuthForAction(
        'Veuillez vous connecter avant d’ajouter votre véhicule configuré au panier.',
        `${location.pathname}${location.search}`,
      )
    ) {
      return;
    }
    if (!validatedQuote || !currentModel || !currentVariant) return;
    setCartVehicle({
      configuration: {
        modelId: currentModel.id,
        variantId: currentVariant.id,
        colorId,
        wheelId,
        interiorId,
        optionIds,
        accessoryIds,
        marketCode: 'FR',
        displayCurrency: currency,
      },
      quote: validatedQuote,
    });
    setCartOpen(true);
  }

  function handleShareConfig() {
    if (!currentModel || !currentVariant) return;
    const url = `${window.location.origin}/configurateur?model=${currentModel.id}&variant=${currentVariant.id}`;
    void navigator.clipboard?.writeText(url);
    showToast('Lien de configuration copié dans le presse-papiers.');
  }

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-black/10">
        <div>
          <p className="text-xs text-[#8A8A8A]">Moteur de compatibilité certifié · France (EUR TTC)</p>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Configurateur Tesla</h1>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                step === idx
                  ? 'bg-[#111111] text-white'
                  : 'bg-[#F4F4F4] text-[#8A8A8A] hover:text-[#111111]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Visual 2D Preview + Live Spec Strip */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
          <div className="relative rounded-lg overflow-hidden bg-[#F4F4F4] aspect-[16/10] border border-black/10">
            <VehicleImage src={currentModel.imageUrl} alt={currentModel.modelName} className="w-full h-full object-cover" />
            <div className="absolute bottom-4 left-4 right-4 bg-white/92 backdrop-blur px-4 py-3 rounded-md border border-black/10 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                  style={{ backgroundColor: activeColor?.hex ?? '#FFFFFF' }}
                />
                <span className="font-semibold">
                  {currentModel.modelName} · {currentVariant.name}
                </span>
              </div>
              <div className="flex items-center gap-4 font-mono tabular-nums">
                <span>{estimatedRangeKm} km WLTP</span>
                <span>{currentVariant.acceleration0100Sec} s (0-100)</span>
                <span>{currentVariant.topSpeedKmh} km/h</span>
              </div>
            </div>
          </div>

          <p className="text-xs text-[#8A8A8A]">
            Visualisation 2D haute définition optimisée · Les caractéristiques et options incompatibles sont
            automatiquement adaptées à votre sélection.
          </p>
        </div>

        {/* Right Interactive Step Controls */}
        <div className="lg:col-span-5 border border-black/10 rounded-lg p-6 space-y-6 bg-white">
          {step === 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold">Étape 1 · Sélection du modèle</h2>
              {catalog.models.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setModelId(m.id);
                    if (m.variants[0]) setVariantId(m.variants[0].id);
                  }}
                  className={`w-full text-left p-4 rounded-md border flex items-center justify-between ${
                    m.id === modelId ? 'border-[#111111] bg-[#F4F4F4]' : 'border-black/15 hover:border-black/40'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-sm">{m.modelName}</p>
                    <p className="text-xs text-[#8A8A8A]">
                      {m.generation} · {m.year}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums">
                    {formatMoneyCents(convertEurCents(m.variants[0]?.basePriceCents ?? 0, currency), currency)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold">Étape 2 · Motorisation et transmission</h2>
              {currentModel.variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVariantId(v.id)}
                  className={`w-full text-left p-4 rounded-md border flex items-center justify-between gap-4 ${
                    v.id === variantId ? 'border-[#111111] bg-[#F4F4F4]' : 'border-black/15 hover:border-black/40'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-sm">{v.name}</p>
                    <p className="text-xs text-[#8A8A8A] tabular-nums">
                      {v.drivetrain} · {v.wltpRangeKm} km WLTP
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums shrink-0">
                    {formatMoneyCents(convertEurCents(v.basePriceCents, currency), currency)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-bold">Étape 3 · Coloris extérieur</h2>
              <div className="grid grid-cols-1 gap-2.5">
                {compatibleColors.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColorId(c.id)}
                    className={`p-3.5 rounded-md border flex items-center justify-between ${
                      c.id === colorId ? 'border-[#111111] bg-[#F4F4F4]' : 'border-black/15 hover:border-black/40'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full border border-black/20" style={{ backgroundColor: c.hex }} />
                      <span className="text-sm font-medium">{c.name}</span>
                    </div>
                    <span className="font-mono text-xs tabular-nums">
                      {c.priceCents === 0 ? 'Inclus' : `+ ${formatMoneyCents(convertEurCents(c.priceCents, currency), currency)}`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-bold">Étape 4 · Jantes compatibles</h2>
              {compatibleWheels.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWheelId(w.id)}
                  className={`w-full p-3.5 rounded-md border flex items-center justify-between text-left ${
                    w.id === wheelId ? 'border-[#111111] bg-[#F4F4F4]' : 'border-black/15 hover:border-black/40'
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium">{w.name}</p>
                    <p className="text-xs text-[#8A8A8A] tabular-nums">
                      Impact autonomie : {w.rangeImpactKm === 0 ? 'aucun' : `${w.rangeImpactKm} km WLTP`}
                    </p>
                  </div>
                  <span className="font-mono text-xs tabular-nums">
                    {w.priceCents === 0 ? 'Inclus' : `+ ${formatMoneyCents(convertEurCents(w.priceCents, currency), currency)}`}
                  </span>
                </button>
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-bold">Étape 5 · Finition intérieure</h2>
              {compatibleInteriors.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  onClick={() => setInteriorId(i.id)}
                  className={`w-full p-3.5 rounded-md border flex items-center justify-between ${
                    i.id === interiorId ? 'border-[#111111] bg-[#F4F4F4]' : 'border-black/15 hover:border-black/40'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full border border-black/20" style={{ backgroundColor: i.swatchHex }} />
                    <span className="text-sm font-medium">{i.name}</span>
                  </div>
                  <span className="font-mono text-xs tabular-nums">
                    {i.priceCents === 0 ? 'Inclus' : `+ ${formatMoneyCents(convertEurCents(i.priceCents, currency), currency)}`}
                  </span>
                </button>
              ))}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold">Étape 6 · Options compatibles</h2>
              {compatibleOptions.length === 0 ? (
                <p className="text-xs text-[#8A8A8A]">Aucune option supplémentaire applicable sur ce véhicule.</p>
              ) : (
                compatibleOptions.map((o) => {
                  const selected = optionIds.includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => toggleOption(o.id)}
                      className={`w-full text-left p-4 rounded-md border flex items-start justify-between gap-3 ${
                        selected ? 'border-[#111111] bg-[#F4F4F4]' : 'border-black/15 hover:border-black/40'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold flex items-center gap-2">
                          <span>{o.name}</span>
                          {selected && <Check className="w-4 h-4 text-[#16A34A]" />}
                        </p>
                        <p className="text-xs text-[#8A8A8A] mt-1">{o.description}</p>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums shrink-0">
                        + {formatMoneyCents(convertEurCents(o.priceCents, currency), currency)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold">Étape 7 · Accessoires compatibles</h2>
              <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                {compatibleAccessories.map((a) => {
                  const selected = accessoryIds.includes(a.id);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => toggleAccessory(a.id)}
                      className={`w-full text-left p-3.5 rounded-md border flex items-center justify-between gap-3 ${
                        selected ? 'border-[#111111] bg-[#F4F4F4]' : 'border-black/15 hover:border-black/40'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-semibold">{a.name}</p>
                        <p className="text-[11px] text-[#8A8A8A]">{a.categoryLabel} · {a.sku}</p>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums shrink-0">
                        + {formatMoneyCents(convertEurCents(a.priceCents, currency), currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step >= 7 && validatedQuote && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-bold">
                {step === 7 ? 'Étape 8 · Récapitulatif détaillé' : 'Étape 9 · Sauvegarde & Devis'}
              </h2>
              <dl className="divide-y divide-black/10 text-xs">
                {[
                  ['Prix de base véhicule', validatedQuote.basePriceCents],
                  ['Coloris extérieur', validatedQuote.colorPriceCents],
                  ['Jantes', validatedQuote.wheelPriceCents],
                  ['Intérieur', validatedQuote.interiorPriceCents],
                  ['Options sélectionnées', validatedQuote.optionsPriceCents],
                  ['Accessoires compatibles', validatedQuote.accessoriesPriceCents],
                  ['Transport & mise à la route France', validatedQuote.transportAndPrepCents],
                  ['Dont TVA France incluse (20 %)', validatedQuote.vatIncludedCents],
                ].map(([label, cents]) => (
                  <div key={String(label)} className="py-2 flex items-center justify-between">
                    <dt className="text-[#8A8A8A]">{label}</dt>
                    <dd className="font-mono tabular-nums">
                      {formatMoneyCents(convertEurCents(Number(cents), currency), currency)}
                    </dd>
                  </div>
                ))}
              </dl>

              {step === 8 && (
                <div className="space-y-3 pt-2">
                  <label className="block text-xs font-medium">
                    Nom de votre configuration
                    <input
                      type="text"
                      value={configLabel}
                      onChange={(e) => setConfigLabel(e.target.value)}
                      className="mt-1 w-full px-3 py-2 border border-black/15 rounded-md text-xs"
                    />
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveToSupabase}
                      className="py-2 px-3 border border-black/15 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#F4F4F4]"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Sauvegarder</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="py-2 px-3 border border-black/15 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#F4F4F4]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Devis PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShareConfig}
                      className="py-2 px-3 border border-black/15 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#F4F4F4]"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Partager</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {validationError && <p className="text-xs text-[#DC2626]">{validationError}</p>}

          {/* Total Bar + Navigation */}
          <div className="pt-4 border-t border-black/10 space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-[#8A8A8A]">Total estimé France ({currency})</span>
              <span className="font-mono text-xl font-bold tabular-nums">
                {validatedQuote
                  ? formatMoneyCents(convertEurCents(validatedQuote.totalEurCents, currency), currency)
                  : '—'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={step === 0}
                onClick={() => setStep((s) => Math.max(s - 1, 0))}
                className="px-4 py-2.5 border border-black/15 rounded-md text-xs font-medium disabled:opacity-40"
              >
                Précédent
              </button>

              {step < STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(s + 1, STEPS.length - 1))}
                  className="flex-1 py-2.5 px-4 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C]"
                >
                  Continuer
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!validatedQuote}
                  onClick={handleAddConfigToCart}
                  className="flex-1 py-2.5 px-4 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] inline-flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  {user ? <ShoppingBag className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  <span>{user ? 'Ajouter au panier' : 'Se connecter pour ajouter au panier'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
