import type { AcquisitionPlanCalculation, AcquisitionPlanScheduleItem, CurrencyCode } from '../../shared/types.ts';
import { CURRENCY_RATES_FROM_EUR } from '../data/catalog.ts';

export interface AcquisitionPlanInput {
  vehiclePriceEurCents: number;
  depositPct: number;
  installmentsCount: number;
  frequency: 'monthly' | 'biweekly' | 'weekly';
  displayCurrency: CurrencyCode;
}

export function calculateAcquisitionPlan(input: AcquisitionPlanInput): AcquisitionPlanCalculation {
  const fx = CURRENCY_RATES_FROM_EUR[input.displayCurrency] ?? CURRENCY_RATES_FROM_EUR.EUR;
  const priceDisplayCents = Math.round(input.vehiclePriceEurCents * fx.rate);
  const clampedDepositPct = Math.min(Math.max(input.depositPct, 10), 80);
  const count = Math.min(Math.max(Math.round(input.installmentsCount), 3), 48);

  const initialDepositCents = Math.round((priceDisplayCents * clampedDepositPct) / 100);
  const adminFeeCents = Math.round(priceDisplayCents * 0.005); // 0.5% frais administratifs de gestion de dossier (indicatif)
  const remainingPrincipalCents = Math.max(priceDisplayCents - initialDepositCents, 0);
  const baseInstallmentCents = Math.floor(remainingPrincipalCents / count);
  const remainderCents = remainingPrincipalCents - baseInstallmentCents * count;

  const daysStep = input.frequency === 'weekly' ? 7 : input.frequency === 'biweekly' ? 14 : 30;
  const startDate = new Date();
  const schedule: AcquisitionPlanScheduleItem[] = [];

  let cumulative = initialDepositCents;
  for (let i = 1; i <= count; i++) {
    const due = new Date(startDate.getTime() + i * daysStep * 24 * 60 * 60 * 1000);
    const amountCents = i === count ? baseInstallmentCents + remainderCents : baseInstallmentCents;
    cumulative += amountCents;
    schedule.push({
      sequence: i,
      dueDate: due.toISOString().slice(0, 10),
      amountCents,
      cumulativeCents: cumulative,
      remainingCents: Math.max(priceDisplayCents - cumulative, 0),
    });
  }

  return {
    vehiclePriceCents: priceDisplayCents,
    initialDepositCents,
    adminFeeCents,
    financedByPlanCents: remainingPrincipalCents,
    installmentsCount: count,
    installmentAmountCents: baseInstallmentCents,
    frequency: input.frequency,
    gracePeriodDays: 7,
    currency: input.displayCurrency,
    isBankCredit: false,
    legalDisclaimer:
      'MY TESLA PLAN est un programme d’acquisition progressive par versements affectés, juridiquement distinct d’un crédit automobile ou d’un prêt bancaire. La livraison du véhicule intervient après règlement complet des conditions contractuelles.',
    schedule,
  };
}

export interface ImportEstimateInput {
  vehiclePriceEurCents: number;
  destinationCountry: 'FR' | 'US' | 'BJ';
  originRegion: 'EU' | 'US';
}

export function calculateImportCostEstimate(input: ImportEstimateInput) {
  const base = input.vehiclePriceEurCents;
  const isIntraEuToFr = input.destinationCountry === 'FR' && input.originRegion === 'EU';

  const transportCents = isIntraEuToFr ? 95000 : 280000;
  const insuranceCents = Math.round(base * (isIntraEuToFr ? 0.004 : 0.012));
  const customsDutyCents = isIntraEuToFr ? 0 : Math.round(base * (input.destinationCountry === 'BJ' ? 0.2 : 0.1));
  const vatRate = input.destinationCountry === 'FR' ? 0.2 : input.destinationCountry === 'BJ' ? 0.18 : 0.0;
  // Base prix déjà TTC pour EU->FR, sinon calcul estimatif hors TVA puis TVA locale
  const vatCents = isIntraEuToFr ? 0 : Math.round((base + transportCents + customsDutyCents) * vatRate);
  const transitFeesCents = isIntraEuToFr ? 0 : 65000;
  const homologationCents = isIntraEuToFr ? 0 : 180000;
  const registrationCents = input.destinationCountry === 'FR' ? 1376 : 45000; // Taxe fixe régionale véhicule électrique FR (~13,76 €)
  const finalDeliveryCents = 49000;

  const totalEstimatedCents =
    base +
    transportCents +
    insuranceCents +
    customsDutyCents +
    vatCents +
    transitFeesCents +
    homologationCents +
    registrationCents +
    finalDeliveryCents;

  return {
    destinationCountry: input.destinationCountry,
    originRegion: input.originRegion,
    currency: 'EUR' as const,
    isDefinitive: isIntraEuToFr,
    items: [
      { label: 'Prix véhicule de référence', amountCents: base, confirmed: true },
      { label: 'Transport logistique', amountCents: transportCents, confirmed: false },
      { label: 'Assurance transport', amountCents: insuranceCents, confirmed: false },
      { label: 'Droits de douane estimés', amountCents: customsDutyCents, confirmed: isIntraEuToFr },
      { label: isIntraEuToFr ? 'TVA (déjà incluse dans tarif FR)' : 'TVA / Taxes locales à l’import', amountCents: vatCents, confirmed: isIntraEuToFr },
      { label: 'Frais de transit portuaire/douane', amountCents: transitFeesCents, confirmed: isIntraEuToFr },
      { label: 'Homologation & conformité (RTI/COC)', amountCents: homologationCents, confirmed: isIntraEuToFr },
      { label: 'Immatriculation (Carte grise VE)', amountCents: registrationCents, confirmed: false },
      { label: 'Livraison finale client', amountCents: finalDeliveryCents, confirmed: false },
    ],
    totalEstimatedCents,
    disclaimer: isIntraEuToFr
      ? 'Estimation indicative pour livraison en France métropolitaine depuis un circuit européen homologué.'
      : 'Montants estimatifs uniquement : certains frais douaniers ou d’homologation locale restent à confirmer par dossier.',
  };
}
