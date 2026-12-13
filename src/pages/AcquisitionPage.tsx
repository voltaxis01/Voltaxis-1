import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calculator, Globe2, Landmark, Lock, ShieldAlert, ArrowRight, Wallet, CheckCircle2, ShoppingBag } from 'lucide-react';
import type {
  AcquisitionPlanCalculation,
  MarketCode,
  VehicleColor,
  VehicleInterior,
  VehicleModel,
  VehicleOption,
  VehicleWheel,
} from '../../shared/types';
import { usePlatform } from '../context/PlatformContext';
import { convertEurCents, formatMoneyCents } from '../utils/format';
import {
  estimateEthFromEurCents,
  isValidEvmAddress,
  sendEthPaymentViaMetaMask,
} from '../utils/metamask';

type AcquisitionTab = 'plan' | 'financing' | 'import';
type PaymentMode = 'full' | 'installment';

interface ImportEstimate {
  originRegion: 'EU' | 'US';
  destinationCountry: MarketCode;
  currency: 'EUR';
  isDefinitive: boolean;
  items: { label: string; amountCents: number; confirmed: boolean }[];
  totalEstimatedCents: number;
  disclaimer: string;
}

export function AcquisitionPage() {
  const {
    currency,
    user,
    authLoading,
    accessToken,
    siteSettings,
    setCartVehicle,
    setCartOpen,
    requireAuthForAction,
    showToast,
  } = usePlatform();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AcquisitionTab>('plan');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('full');

  const [vehicles, setVehicles] = useState<VehicleModel[]>([]);
  const [colors, setColors] = useState<VehicleColor[]>([]);
  const [wheels, setWheels] = useState<VehicleWheel[]>([]);
  const [interiors, setInteriors] = useState<VehicleInterior[]>([]);
  const [options, setOptions] = useState<VehicleOption[]>([]);

  const [selectedSlug, setSelectedSlug] = useState<string>('model-3');
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [addingToCart, setAddingToCart] = useState(false);

  // MY TESLA PLAN state
  const [depositPct, setDepositPct] = useState<number>(20);
  const [installmentsCount, setInstallmentsCount] = useState<number>(24);
  const [frequency, setFrequency] = useState<'monthly' | 'biweekly' | 'weekly'>('monthly');
  const [plan, setPlan] = useState<AcquisitionPlanCalculation | null>(null);
  const [planLoading, setPlanLoading] = useState<boolean>(false);
  const [acceptedPlanTerms, setAcceptedPlanTerms] = useState<boolean>(false);
  const [payingDeposit, setPayingDeposit] = useState<boolean>(false);
  const [planError, setPlanError] = useState<string | null>(null);

  // Indicative partner financing state
  const [finMonths, setFinMonths] = useState<number>(48);
  const [finDepositPct, setFinDepositPct] = useState<number>(20);
  const [finIndicativeApr, setFinIndicativeApr] = useState<number>(4.9);

  // International import state
  const [destinationCountry, setDestinationCountry] = useState<MarketCode>('FR');
  const [originRegion, setOriginRegion] = useState<'EU' | 'US'>('EU');
  const [importEstimate, setImportEstimate] = useState<ImportEstimate | null>(null);
  const [importLoading, setImportLoading] = useState<boolean>(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/v1/vehicles').then((r) => r.json()),
      fetch('/api/v1/configurator/options').then((r) => r.json()),
    ]).then(([vehData, optData]) => {
      const list = (vehData.vehicles ?? []).filter(
        (v: VehicleModel) => v.commercialStatus !== 'unavailable' && v.variants[0]?.basePriceCents > 0,
      );
      setVehicles(list);
      if (list.length > 0) {
        setSelectedSlug(list[0].slug);
        setSelectedVariantId(list[0].variants[0]?.id ?? '');
      }
      setColors(optData.colors ?? []);
      setWheels(optData.wheels ?? []);
      setInteriors(optData.interiors ?? []);
      setOptions(optData.options ?? []);
    });
  }, []);

  const activeVehicle = vehicles.find((v) => v.slug === selectedSlug) ?? vehicles[0];
  const activeVariant =
    activeVehicle?.variants.find((vr) => vr.id === selectedVariantId) ?? activeVehicle?.variants[0];

  useEffect(() => {
    if (activeVehicle && !activeVehicle.variants.some((vr) => vr.id === selectedVariantId)) {
      setSelectedVariantId(activeVehicle.variants[0]?.id ?? '');
    }
  }, [activeVehicle, selectedVariantId]);

  const compatibleOptions = options.filter((opt) => {
    if (opt.excludedModelIds?.includes(activeVehicle?.id ?? '')) return false;
    if (opt.compatibleVariantIds && activeVariant && !opt.compatibleVariantIds.includes(activeVariant.id)) {
      return false;
    }
    return true;
  });

  const selectedOptionsTotalCents = compatibleOptions
    .filter((o) => selectedOptionIds.includes(o.id))
    .reduce((sum, o) => sum + o.priceCents, 0);

  const vehiclePriceEurCents = (activeVariant?.basePriceCents ?? 4199000) + selectedOptionsTotalCents;

  useEffect(() => {
    if (!vehiclePriceEurCents) return;
    setPlanLoading(true);
    fetch('/api/v1/acquisition-plans/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehiclePriceEurCents,
        depositPct,
        installmentsCount,
        frequency,
        displayCurrency: currency,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.plan) setPlan(d.plan);
      })
      .finally(() => setPlanLoading(false));
  }, [vehiclePriceEurCents, depositPct, installmentsCount, frequency, currency]);

  useEffect(() => {
    if (!vehiclePriceEurCents) return;
    setImportLoading(true);
    fetch('/api/v1/logistics/import-estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehiclePriceEurCents,
        destinationCountry,
        originRegion,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.estimate) setImportEstimate(d.estimate);
      })
      .finally(() => setImportLoading(false));
  }, [vehiclePriceEurCents, destinationCountry, originRegion]);

  function toggleOption(optId: string) {
    setSelectedOptionIds((prev) =>
      prev.includes(optId) ? prev.filter((id) => id !== optId) : [...prev, optId],
    );
  }

  async function handleFullPaymentToCart() {
    if (!requireAuthForAction('Connectez-vous à votre compte avant d’ajouter un véhicule au panier.', '/acquisition')) {
      return;
    }
    if (!activeVehicle || !activeVariant) return;
    setAddingToCart(true);
    try {
      const compatColor = colors.find((c) => c.compatibleModelIds.includes(activeVehicle.id)) ?? colors[0];
      const compatWheel =
        wheels.find((w) => w.compatibleVariantIds.includes(activeVariant.id)) ?? wheels[0];
      const compatInterior =
        interiors.find((i) => i.compatibleModelIds.includes(activeVehicle.id)) ?? interiors[0];

      const configuration = {
        modelId: activeVehicle.id,
        variantId: activeVariant.id,
        colorId: compatColor?.id ?? 'pearl-white',
        wheelId: compatWheel?.id ?? 'photon-18',
        interiorId: compatInterior?.id ?? 'all-black',
        optionIds: selectedOptionIds.filter((id) => compatibleOptions.some((o) => o.id === id)),
        accessoryIds: [],
        marketCode: 'FR' as const,
        displayCurrency: currency,
      };

      const res = await fetch('/api/v1/quotes/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(configuration),
      });
      const data = await res.json();
      if (!res.ok || !data.quote) {
        showToast(data.error || 'Impossible de préparer le devis véhicule.');
        return;
      }

      setCartVehicle({ configuration, quote: data.quote });
      setCartOpen(true);
      showToast(`${activeVehicle.modelName} ajouté au panier avec vos options.`);
    } catch {
      showToast('Erreur réseau lors de l’ajout au panier.');
    } finally {
      setAddingToCart(false);
    }
  }

  async function handlePayInitialDepositMetaMask() {
    setPlanError(null);
    if (!activeVehicle || !activeVariant || !plan) return;
    if (!user) {
      showToast('Connectez-vous à votre espace client avant de verser le premier acompte.');
      navigate('/compte?redirect=/acquisition');
      return;
    }
    if (!acceptedPlanTerms) {
      setPlanError('Veuillez lire et accepter les modalités de l’échéancier MY TESLA PLAN avant de payer.');
      return;
    }
    if (!isValidEvmAddress(siteSettings.cryptoWalletAddress || '')) {
      setPlanError(
        'Le service de règlement crypto MetaMask est en cours d’activation. Merci de réessayer ou de contacter notre support.',
      );
      return;
    }

    const depositEurCents = Math.round((vehiclePriceEurCents * depositPct) / 100);
    setPayingDeposit(true);
    try {
      const receipt = await sendEthPaymentViaMetaMask({
        toAddress: siteSettings.cryptoWalletAddress,
        eurCents: depositEurCents,
        ethEurRate: siteSettings.cryptoEthEurRate || 3200,
      });

      const idempotencyKey = `mtp_init_${user.id.slice(0, 8)}_${Date.now()}`;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const res = await fetch('/api/v1/acquisition-plans', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          vehicleSlug: activeVehicle.slug,
          vehicleLabel: `${activeVehicle.modelName} — ${activeVariant.name}`,
          vehiclePriceEurCents,
          depositPct,
          installmentsCount,
          frequency,
          acceptedContract: true,
          idempotencyKey,
          txHash: receipt.txHash,
          walletAddress: receipt.walletAddress,
          networkChainId: receipt.chainId,
          cryptoAmount: receipt.cryptoAmount,
          tokenSymbol: receipt.tokenSymbol,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPlanError(data.error || 'Impossible d’enregistrer le plan MY TESLA PLAN.');
        return;
      }

      showToast(`1er acompte versé (${data.plan.plan_number}). Redirection vers votre tableau de bord.`);
      navigate('/compte');
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Transaction MetaMask annulée ou refusée.');
    } finally {
      setPayingDeposit(false);
    }
  }

  // Indicative financing math (educational simulation only)
  const finDepositCents = Math.round((vehiclePriceEurCents * finDepositPct) / 100);
  const finPrincipalCents = Math.max(0, vehiclePriceEurCents - finDepositCents);
  const monthlyRate = finIndicativeApr / 100 / 12;
  const finMonthlyPaymentCents =
    monthlyRate > 0
      ? Math.round(
          (finPrincipalCents * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -finMonths)),
        )
      : Math.round(finPrincipalCents / finMonths);
  const finTotalRepaidCents = finMonthlyPaymentCents * finMonths + finDepositCents;
  const finTotalCostCents = Math.max(0, finTotalRepaidCents - vehiclePriceEurCents);

  const merchantWalletConfigured = isValidEvmAddress(siteSettings.cryptoWalletAddress || '');
  const fullOrderEth = estimateEthFromEurCents(vehiclePriceEurCents, siteSettings.cryptoEthEurRate || 3200);
  const depositEurCents = Math.round((vehiclePriceEurCents * depositPct) / 100);
  const depositEth = estimateEthFromEurCents(depositEurCents, siteSettings.cryptoEthEurRate || 3200);

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-12 space-y-10">
      <div className="border-b border-black/10 pb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-[#8A8A8A]">
            Acquisition intégrale ou par acompte · Règlement sécurisé MetaMask
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight mt-1">
            Acquisition, MY TESLA PLAN &amp; Import
          </h1>
          <p className="text-sm text-[#8A8A8A] mt-2 max-w-2xl">
            Choisissez de régler votre véhicule comptant en une fois via votre panier et la page commande, ou
            échelonnez votre acquisition par acomptes programmés en crypto MetaMask.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('plan')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md border transition-colors ${
              tab === 'plan'
                ? 'bg-[#111111] text-white border-[#111111]'
                : 'bg-white text-[#111111] border-black/15 hover:border-black/40'
            }`}
          >
            <Calculator className="w-4 h-4" />
            <span>Acquisition &amp; MY TESLA PLAN</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('financing')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md border transition-colors ${
              tab === 'financing'
                ? 'bg-[#111111] text-white border-[#111111]'
                : 'bg-white text-[#111111] border-black/15 hover:border-black/40'
            }`}
          >
            <Landmark className="w-4 h-4" />
            <span>Financement partenaire</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md border transition-colors ${
              tab === 'import'
                ? 'bg-[#111111] text-white border-[#111111]'
                : 'bg-white text-[#111111] border-black/15 hover:border-black/40'
            }`}
          >
            <Globe2 className="w-4 h-4" />
            <span>Calculateur d’importation</span>
          </button>
        </div>
      </div>

      {/* Vehicle + Variant Selector Bar */}
      <div className="bg-[#F4F4F4] border border-black/10 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {activeVehicle?.imageUrl && (
            <img
              src={activeVehicle.imageUrl}
              alt={activeVehicle.modelName}
              className="w-24 h-16 object-cover rounded border border-black/10 bg-white hidden sm:block"
            />
          )}
          <div>
            <label htmlFor="acq-vehicle-select" className="block text-xs font-semibold text-[#111111]">
              Véhicule &amp; version sélectionnés (Tarif France TTC vérifié)
            </label>
            <p className="text-xs text-[#8A8A8A] mt-0.5">
              Sélectionnez le modèle et la finition pour préparer votre paiement intégral ou votre échéancier.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <select
            id="acq-vehicle-select"
            value={selectedSlug}
            onChange={(e) => setSelectedSlug(e.target.value)}
            className="px-3 py-2 bg-white border border-black/15 rounded-md text-xs font-semibold"
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.slug}>
                {v.modelName} ({v.year})
              </option>
            ))}
          </select>

          {activeVehicle && (
            <select
              aria-label="Sélectionner la version"
              value={activeVariant?.id ?? ''}
              onChange={(e) => setSelectedVariantId(e.target.value)}
              className="px-3 py-2 bg-white border border-black/15 rounded-md text-xs font-medium"
            >
              {activeVehicle.variants.map((vr) => (
                <option key={vr.id} value={vr.id}>
                  {vr.name} — {formatMoneyCents(convertEurCents(vr.basePriceCents, currency), currency)}
                </option>
              ))}
            </select>
          )}

          <Link
            to="/configurateur"
            className="text-xs font-semibold text-[#E82127] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>Configurateur complet</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Payment Modes & Options Gate: Require Authentication */}
      {(tab === 'plan' || tab === 'financing') && (authLoading ? (
        <div className="h-64 bg-[#F4F4F4] rounded-lg animate-pulse" />
      ) : !user ? (
        <div className="border border-black/10 rounded-lg p-10 md:p-12 text-center space-y-5 bg-[#F4F4F4]">
          <div className="w-12 h-12 rounded-full bg-[#111111] text-white inline-flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-2 max-w-xl mx-auto">
            <h2 className="font-display text-2xl font-bold text-[#111111]">
              Connexion requise pour accéder aux modes et options de paiement
            </h2>
            <p className="text-xs md:text-sm text-[#8A8A8A] leading-relaxed">
              Pour choisir entre le paiement intégral (comptant), le règlement par acomptes MY TESLA PLAN ou les
              options de financement et ajouter votre véhicule au panier, connectez-vous ou créez votre compte client.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              to="/compte?redirect=/acquisition"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] transition-colors"
            >
              <span>Se connecter / Créer un compte</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={() => setTab('import')}
              className="inline-flex items-center px-5 py-3 bg-white border border-black/15 text-xs font-semibold rounded-md hover:border-black/40"
            >
              Consulter le calculateur d’importation
            </button>
          </div>
        </div>
      ) : null)}

      {/* Tab 1: Full Payment vs MY TESLA PLAN */}
      {user && tab === 'plan' && (
        <div className="space-y-8">
          {/* Payment Form Selector */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setPaymentMode('full')}
              className={`p-5 rounded-lg border text-left transition-all ${
                paymentMode === 'full'
                  ? 'border-[#111111] bg-white shadow-sm ring-1 ring-[#111111]'
                  : 'border-black/15 bg-[#F4F4F4]/60 hover:border-black/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold">Paiement intégral (Comptant)</span>
                <ShoppingBag className="w-5 h-5 text-[#E82127]" />
              </div>
              <p className="text-xs text-[#8A8A8A] mt-2 leading-relaxed">
                Réglez la totalité du véhicule en une seule transaction sécurisée MetaMask. Vous êtes dirigé vers votre
                panier avec vos options puis vers la page commande.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setPaymentMode('installment')}
              className={`p-5 rounded-lg border text-left transition-all ${
                paymentMode === 'installment'
                  ? 'border-[#111111] bg-white shadow-sm ring-1 ring-[#111111]'
                  : 'border-black/15 bg-[#F4F4F4]/60 hover:border-black/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold">Paiement par acompte (MY TESLA PLAN)</span>
                <Wallet className="w-5 h-5 text-[#111111]" />
              </div>
              <p className="text-xs text-[#8A8A8A] mt-2 leading-relaxed">
                Prenez connaissance des modalités et du plan d’échéances, puis versez immédiatement le premier acompte
                en crypto MetaMask pour activer votre suivi automatique.
              </p>
            </button>
          </div>

          {paymentMode === 'full' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 border border-black/10 rounded-lg p-6 bg-white space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold">Options &amp; préparation du panier</h2>
                  <p className="text-xs text-[#8A8A8A] mt-1">
                    Ajoutez les options constructeurs souhaitées puis accédez au panier d’achat et à la page commande
                    pour signer le paiement MetaMask.
                  </p>
                </div>

                <div className="space-y-3">
                  {compatibleOptions.map((opt) => {
                    const checked = selectedOptionIds.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-start justify-between gap-4 p-4 rounded-md border cursor-pointer transition-colors ${
                          checked ? 'border-[#111111] bg-[#F4F4F4]' : 'border-black/10 bg-white'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOption(opt.id)}
                            className="mt-1 accent-[#111111]"
                          />
                          <div>
                            <p className="text-sm font-semibold">{opt.name}</p>
                            <p className="text-xs text-[#8A8A8A] mt-0.5">{opt.description}</p>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-bold tabular-nums shrink-0">
                          +{formatMoneyCents(convertEurCents(opt.priceCents, currency), currency)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 border border-black/10 rounded-lg p-6 bg-[#F4F4F4] space-y-5 self-start">
                <div>
                  <p className="text-xs font-mono text-[#8A8A8A]">ACQUISITION COMPTANT · FRANCE (EUR TTC)</p>
                  <h3 className="font-display text-xl font-bold mt-1">
                    {activeVehicle?.modelName} — {activeVariant?.name}
                  </h3>
                </div>

                <div className="space-y-2 text-xs border-y border-black/10 py-4">
                  <div className="flex justify-between">
                    <span className="text-[#8A8A8A]">Tarif véhicule TTC</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatMoneyCents(convertEurCents(activeVariant?.basePriceCents ?? 0, currency), currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8A8A]">Options ajoutées</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatMoneyCents(convertEurCents(selectedOptionsTotalCents, currency), currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-black/10 text-sm">
                    <span className="font-semibold">Total estimé (hors frais dossier)</span>
                    <span className="font-mono font-bold text-[#111111] tabular-nums">
                      {formatMoneyCents(convertEurCents(vehiclePriceEurCents, currency), currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-[#8A8A8A]">
                    <span>Contre-valeur crypto indicative</span>
                    <span className="font-mono font-semibold text-[#111111] tabular-nums">
                      ~{fullOrderEth.ethAmountStr} ETH
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={addingToCart}
                    onClick={handleFullPaymentToCart}
                    className="w-full py-3.5 px-5 bg-[#E82127] text-white text-sm font-semibold rounded-md hover:bg-[#c81b20] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>{addingToCart ? 'Préparation du panier...' : 'Ouvrir le panier avec mes options'}</span>
                  </button>
                  <Link
                    to="/configurateur"
                    className="w-full py-2.5 px-4 bg-white border border-black/15 text-[#111111] text-xs font-semibold rounded-md hover:border-black/40 inline-flex items-center justify-center gap-2"
                  >
                    <span>Personnaliser peinture, jantes &amp; intérieur</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-5 space-y-6 border border-black/10 rounded-lg p-6 bg-white">
                <div>
                  <h2 className="font-display text-xl font-bold">Paramètres MY TESLA PLAN</h2>
                  <p className="text-xs text-[#8A8A8A] mt-1">
                    Acquisition progressive sans intérêt bancaire : l’acompte initial et vos échéances financent 100 %
                    du montant convenu, réglés exclusivement par crypto MetaMask.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-xs font-medium mb-2">
                      <span>Premier acompte initial</span>
                      <span className="font-mono tabular-nums">
                        {depositPct} % ({formatMoneyCents(convertEurCents(depositEurCents, currency), currency)})
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={80}
                      step={5}
                      value={depositPct}
                      onChange={(e) => setDepositPct(Number(e.target.value))}
                      className="w-full accent-[#111111]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-medium mb-2">
                      <span>Nombre d’échéances</span>
                      <span className="font-mono tabular-nums">{installmentsCount} échéances</span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={48}
                      step={1}
                      value={installmentsCount}
                      onChange={(e) => setInstallmentsCount(Number(e.target.value))}
                      className="w-full accent-[#111111]"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-medium mb-2">Fréquence des versements</span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'monthly', label: 'Mensuel' },
                          { id: 'biweekly', label: 'Bimensuel' },
                          { id: 'weekly', label: 'Hebdomadaire' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFrequency(opt.id)}
                          className={`py-2 px-3 text-xs font-medium rounded-md border ${
                            frequency === opt.id
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-white text-[#111111] border-black/15'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="border-t border-black/10 pt-4 space-y-2 text-xs text-[#8A8A8A]">
                  <div className="flex items-start gap-2 text-[#111111]">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#E82127]" />
                    <p className="font-semibold">Modalités juridiques &amp; conditions</p>
                  </div>
                  <p>{plan?.legalDisclaimer}</p>
                  <p>
                    Délai de grâce : <span className="font-mono text-[#111111]">{plan?.gracePeriodDays ?? 7} jours</span>.
                    Chaque versement effectué par MetaMask est vérifié et confirmé automatiquement dans votre espace
                    client sécurisé.
                  </p>
                </div>

                {/* First Deposit Action Card */}
                <div className="border border-black/15 bg-[#F4F4F4] rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">1er acompte à verser maintenant</span>
                    <span className="font-mono font-bold text-sm tabular-nums">
                      {depositEth.ethAmountStr} ETH
                    </span>
                  </div>
                  {!merchantWalletConfigured && (
                    <p className="text-[11px] text-[#F59E0B]">
                      Le règlement crypto est en cours de finalisation technique. Veuillez contacter notre support ou
                      réessayer dans un instant.
                    </p>
                  )}

                  <label className="flex items-start gap-2 text-xs text-[#111111]/85 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedPlanTerms}
                      onChange={(e) => setAcceptedPlanTerms(e.target.checked)}
                      className="mt-0.5 accent-[#111111]"
                    />
                    <span>
                      J’ai pris connaissance des modalités du plan MY TESLA PLAN et de l’échéancier ci-contre, et je
                      souhaite verser le 1er acompte en crypto uniquement (MetaMask).
                    </span>
                  </label>

                  {planError && <p className="text-xs text-[#DC2626] font-medium">{planError}</p>}

                  <button
                    type="button"
                    disabled={payingDeposit || !merchantWalletConfigured}
                    onClick={handlePayInitialDepositMetaMask}
                    className="w-full py-3 px-4 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
                  >
                    <Wallet className="w-4 h-4" />
                    <span>
                      {payingDeposit
                        ? 'Signature MetaMask en cours...'
                        : `Verser le 1er acompte par MetaMask (${depositEth.ethAmountStr} ETH)`}
                    </span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-6">
                {planLoading || !plan ? (
                  <div className="h-64 bg-[#F4F4F4] rounded-lg animate-pulse" />
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div className="border border-black/10 rounded-lg p-4">
                        <p className="text-xs text-[#8A8A8A]">Prix véhicule</p>
                        <p className="font-mono text-base font-bold mt-1 tabular-nums">
                          {formatMoneyCents(convertEurCents(plan.vehiclePriceCents, currency), currency)}
                        </p>
                      </div>
                      <div className="border border-black/10 rounded-lg p-4">
                        <p className="text-xs text-[#8A8A8A]">1er acompte initial</p>
                        <p className="font-mono text-base font-bold mt-1 tabular-nums">
                          {formatMoneyCents(convertEurCents(plan.initialDepositCents, currency), currency)}
                        </p>
                      </div>
                      <div className="border border-black/10 rounded-lg p-4">
                        <p className="text-xs text-[#8A8A8A]">Échéance type</p>
                        <p className="font-mono text-base font-bold mt-1 text-[#E82127] tabular-nums">
                          {formatMoneyCents(convertEurCents(plan.installmentAmountCents, currency), currency)}
                        </p>
                      </div>
                      <div className="border border-black/10 rounded-lg p-4">
                        <p className="text-xs text-[#8A8A8A]">Frais de dossier (0,5 %)</p>
                        <p className="font-mono text-base font-bold mt-1 tabular-nums">
                          {formatMoneyCents(convertEurCents(plan.adminFeeCents, currency), currency)}
                        </p>
                      </div>
                    </div>

                    <div className="border border-black/10 rounded-lg overflow-hidden">
                      <div className="bg-[#F4F4F4] px-5 py-3 border-b border-black/10 flex items-center justify-between">
                        <h3 className="font-display text-sm font-semibold">
                          Échéancier prévisionnel ({plan.schedule.length} versements · Crypto MetaMask)
                        </h3>
                        <span className="text-xs text-[#8A8A8A] font-mono tabular-nums">
                          Solde à planifier :{' '}
                          {formatMoneyCents(convertEurCents(plan.financedByPlanCents, currency), currency)}
                        </span>
                      </div>
                      <div className="max-h-96 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-white border-b border-black/10 sticky top-0 text-[#8A8A8A]">
                            <tr>
                              <th className="py-2.5 px-4 font-medium">#</th>
                              <th className="py-2.5 px-4 font-medium">Date prévisionnelle</th>
                              <th className="py-2.5 px-4 font-medium text-right">Versement</th>
                              <th className="py-2.5 px-4 font-medium text-right">Cumulé</th>
                              <th className="py-2.5 px-4 font-medium text-right">Reste véhicule</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/5 font-mono tabular-nums">
                            {plan.schedule.map((item) => (
                              <tr key={item.sequence} className="hover:bg-[#F4F4F4]/60">
                                <td className="py-2 px-4">{item.sequence}</td>
                                <td className="py-2 px-4">{item.dueDate}</td>
                                <td className="py-2 px-4 text-right font-semibold">
                                  {formatMoneyCents(convertEurCents(item.amountCents, currency), currency)}
                                </td>
                                <td className="py-2 px-4 text-right">
                                  {formatMoneyCents(convertEurCents(item.cumulativeCents, currency), currency)}
                                </td>
                                <td className="py-2 px-4 text-right text-[#8A8A8A]">
                                  {formatMoneyCents(convertEurCents(item.remainingCents, currency), currency)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-[#16A34A]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Dès votre 1er versement confirmé, votre véhicule passe automatiquement au suivi dans votre
                        tableau de bord client.
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Partner Financing Simulation */}
      {user && tab === 'financing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 border border-black/10 rounded-lg p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold">Simulation indicative de financement partenaire</h2>
              <p className="text-xs text-[#8A8A8A] mt-1">
                Calculatrice mathématique indicative. VoltAxis n’est pas un établissement de crédit et ne délivre aucune
                décision ou accord bancaire en ligne.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-medium mb-2">
                  <span>Apport personnel</span>
                  <span className="font-mono tabular-nums">{finDepositPct} %</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={5}
                  value={finDepositPct}
                  onChange={(e) => setFinDepositPct(Number(e.target.value))}
                  className="w-full accent-[#111111]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium mb-2">
                  <span>Durée souhaitée</span>
                  <span className="font-mono tabular-nums">{finMonths} mois</span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={72}
                  step={12}
                  value={finMonths}
                  onChange={(e) => setFinMonths(Number(e.target.value))}
                  className="w-full accent-[#111111]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium mb-2">
                  <span>TAEG indicatif de référence</span>
                  <span className="font-mono tabular-nums">{finIndicativeApr.toFixed(1)} %</span>
                </div>
                <input
                  type="range"
                  min={2.5}
                  max={9.5}
                  step={0.1}
                  value={finIndicativeApr}
                  onChange={(e) => setFinIndicativeApr(Number(e.target.value))}
                  className="w-full accent-[#111111]"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 border border-black/10 rounded-lg p-6 space-y-6 bg-[#F4F4F4]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-black/10 rounded-lg p-4">
                <p className="text-xs text-[#8A8A8A]">Capital à financer</p>
                <p className="font-mono text-lg font-bold mt-1 tabular-nums">
                  {formatMoneyCents(convertEurCents(finPrincipalCents, currency), currency)}
                </p>
              </div>
              <div className="bg-white border border-black/10 rounded-lg p-4">
                <p className="text-xs text-[#8A8A8A]">Mensualité indicative</p>
                <p className="font-mono text-lg font-bold mt-1 text-[#E82127] tabular-nums">
                  {formatMoneyCents(convertEurCents(finMonthlyPaymentCents, currency), currency)} / mois
                </p>
              </div>
              <div className="bg-white border border-black/10 rounded-lg p-4">
                <p className="text-xs text-[#8A8A8A]">Coût total indicatif des intérêts</p>
                <p className="font-mono text-lg font-bold mt-1 tabular-nums">
                  {formatMoneyCents(convertEurCents(finTotalCostCents, currency), currency)}
                </p>
              </div>
            </div>

            <div className="bg-white border border-black/10 rounded-lg p-5 text-xs text-[#8A8A8A] space-y-2 leading-relaxed">
              <p className="font-semibold text-[#111111]">
                Mention réglementaire · Un crédit vous engage et doit être remboursé
              </p>
              <p>
                Vérifiez vos capacités de remboursement avant de vous engager. Les montants affichés ci-dessus sont
                calculés à titre purement indicatif sur le taux saisi ; l’offre définitive dépend exclusivement de
                l’étude de solvabilité réalisée par l’organisme bancaire ou partenaire financier agréé.
              </p>
              <Link to="/assistance" className="inline-block text-[#111111] font-semibold underline pt-1">
                Contacter un conseiller commercial pour préparer un dossier
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: International Import Cost Calculator */}
      {tab === 'import' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 border border-black/10 rounded-lg p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold">Estimation logistique &amp; importation</h2>
              <p className="text-xs text-[#8A8A8A] mt-1">
                Évaluez les postes de fret, assurance maritime/routière, droits de douane, TVA locale et homologation
                selon l’origine et la destination.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <span className="block text-xs font-medium mb-2">Origine logistique</span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'EU', label: 'Union Européenne (Berlin / Tilburg)' },
                      { id: 'US', label: 'États-Unis (Fremont / Austin)' },
                    ] as const
                  ).map((reg) => (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => setOriginRegion(reg.id)}
                      className={`p-3 text-left text-xs font-medium rounded-md border ${
                        originRegion === reg.id
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-white text-[#111111] border-black/15'
                      }`}
                    >
                      {reg.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium mb-2">Pays de destination</span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'FR', label: 'France (FR · Lancement)' },
                      { id: 'US', label: 'États-Unis (US)' },
                      { id: 'BJ', label: 'Bénin (BJ · XOF)' },
                    ] as const
                  ).map((dest) => (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() => setDestinationCountry(dest.id)}
                      className={`p-2.5 text-xs font-medium rounded-md border ${
                        destinationCountry === dest.id
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-white text-[#111111] border-black/15'
                      }`}
                    >
                      {dest.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 border border-black/10 rounded-lg overflow-hidden">
            {importLoading || !importEstimate ? (
              <div className="h-64 bg-[#F4F4F4] animate-pulse" />
            ) : (
              <div>
                <div className="bg-[#F4F4F4] px-6 py-4 border-b border-black/10 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display text-base font-bold">
                      Détail estimatif {importEstimate.originRegion} → {importEstimate.destinationCountry}
                    </h3>
                    <p className="text-xs text-[#8A8A8A]">
                      {importEstimate.isDefinitive ? 'Circuit européen homologué' : 'Estimation douanière indicative'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-[#8A8A8A]">Total livré estimé</p>
                    <p className="font-mono text-lg font-bold text-[#E82127] tabular-nums">
                      {formatMoneyCents(convertEurCents(importEstimate.totalEstimatedCents, currency), currency)}
                    </p>
                  </div>
                </div>

                <div className="p-6 divide-y divide-black/10 text-sm">
                  {importEstimate.items.map((row) => (
                    <div key={row.label} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <span className="text-[#111111]/85">{row.label}</span>
                        <span className="ml-2 text-[11px] text-[#8A8A8A]">
                          · {row.confirmed ? 'Confirmé' : 'Estimatif'}
                        </span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatMoneyCents(convertEurCents(row.amountCents, currency), currency)}
                      </span>
                    </div>
                  ))}
                  <p className="pt-4 text-xs text-[#8A8A8A] leading-relaxed">{importEstimate.disclaimer}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
