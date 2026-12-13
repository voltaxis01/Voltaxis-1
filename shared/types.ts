export type CurrencyCode = 'EUR' | 'USD' | 'GBP' | 'CHF' | 'CAD' | 'XOF';
export type LanguageCode =
  | 'fr'
  | 'en'
  | 'es'
  | 'de'
  | 'pt'
  | 'it'
  | 'ar'
  | 'sw'
  | 'ha'
  | 'zh'
  | 'ja'
  | 'hi'
  | 'mi'
  | 'fj'
  | 'sm';
export type MarketCode = 'FR' | 'US' | 'BJ';

export type ModuleMode =
  | 'production'
  | 'sandbox'
  | 'demonstration'
  | 'pending'
  | 'disabled';

export type CommercialStatus =
  | 'available_immediately'
  | 'available_on_order'
  | 'sourcing'
  | 'pre_order'
  | 'in_transit'
  | 'reserved'
  | 'sold'
  | 'unavailable'
  | 'retired';

export type VehicleCondition = 'new' | 'used' | 'demo' | 'refurbished';

export type OrderStatus =
  | 'draft'
  | 'quote_sent'
  | 'awaiting_payment'
  | 'payment_confirmed'
  | 'in_validation'
  | 'confirmed'
  | 'sourcing'
  | 'in_transit'
  | 'preparing'
  | 'ready_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'refund_in_progress'
  | 'refunded'
  | 'disputed';

export type RbacRoleCode =
  | 'super_admin'
  | 'admin'
  | 'tech_admin'
  | 'commercial_director'
  | 'auto_manager'
  | 'inventory_manager'
  | 'order_manager'
  | 'accountant'
  | 'logistics_manager'
  | 'compliance_officer'
  | 'support_manager'
  | 'financial_analyst'
  | 'marketing_manager'
  | 'read_only_auditor';

export interface VehicleOption {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  category: 'autopilot' | 'charging' | 'tow' | 'seating';
  compatibleVariantIds?: string[];
  excludedModelIds?: string[];
}

export interface VehicleColor {
  id: string;
  name: string;
  hex: string;
  priceCents: number;
  compatibleModelIds: string[];
}

export interface VehicleWheel {
  id: string;
  name: string;
  sizeInches: number;
  rangeImpactKm: number;
  priceCents: number;
  compatibleVariantIds: string[];
}

export interface VehicleInterior {
  id: string;
  name: string;
  swatchHex: string;
  priceCents: number;
  compatibleModelIds: string[];
}

export interface VehicleVariant {
  id: string;
  name: string;
  drivetrain: string;
  wltpRangeKm: number;
  acceleration0100Sec: number;
  topSpeedKmh: number;
  powerKw: number | null;
  batteryKwh: number | null;
  consumptionWhKm: number;
  basePriceCents: number;
  referencePriceCents: number;
  currency: CurrencyCode;
  vatIncluded: boolean;
  stockCount: number;
  commercialStatus: CommercialStatus;
  priceVerifiedAt: string;
  priceValidUntil: string;
  priceSource: string;
  validationStatus: 'verified' | 'expired' | 'pending_review';
}

export interface UsedVehicleDetails {
  mileageKm: number;
  firstRegistrationYear: number;
  knownHistory: string;
  generalCondition: string;
  batteryHealthPct: number | null;
  declaredDefects: string[];
  maintenanceHistoryAvailable: boolean;
  inspectionReportRef: string | null;
  warrantyMonths: number;
}

export interface VehicleModel {
  id: string;
  slug: string;
  modelName: string;
  generation: string;
  year: number;
  condition: VehicleCondition;
  marketCode: MarketCode;
  homologationNorm: 'WLTP';
  seats: string;
  cargoLiters: number;
  dimensionsMm: string;
  weightKg: number;
  maxChargeKw: number;
  warrantySummary: string;
  supplierName: string;
  originCountry: string;
  deliveryEstimate: string;
  sourceName: string;
  verifiedAt: string;
  commercialStatus: CommercialStatus;
  imageUrl: string;
  galleryUrls?: string[];
  promoNote?: string;
  summary: string;
  variants: VehicleVariant[];
  usedDetails?: UsedVehicleDetails;
}

export type AccessoryCategoryCode =
  | 'energy_storage'
  | 'software_tech'
  | 'charging'
  | 'interior_protection'
  | 'exterior_protection'
  | 'mats_liners'
  | 'storage'
  | 'wheels_tires'
  | 'lighting'
  | 'transport_racks'
  | 'maintenance'
  | 'parts_consumables'
  | 'keys_electronics'
  | 'lifestyle';

export interface AccessoryItem {
  id: string;
  sku: string;
  category: AccessoryCategoryCode;
  categoryLabel: string;
  name: string;
  description: string;
  highlights?: string[];
  priceCents: number;
  currency: CurrencyCode;
  stockCount: number;
  compatibleModelIds: string[];
  compatibleYears: number[];
  dimensions: string;
  materials: string;
  supplierName: string;
  warrantySummary: string;
  returnPolicy: string;
  shippingFeeCents: number;
  sourceName: string;
  verifiedAt: string;
  imageUrl?: string;
  galleryUrls?: string[];
}

export interface ConfigSelectionPayload {
  modelId: string;
  variantId: string;
  colorId: string;
  wheelId: string;
  interiorId: string;
  optionIds: string[];
  accessoryIds: string[];
  marketCode: MarketCode;
  displayCurrency: CurrencyCode;
}

export interface QuoteBreakdown {
  quoteNumber: string;
  modelName: string;
  variantName: string;
  basePriceCents: number;
  colorPriceCents: number;
  wheelPriceCents: number;
  interiorPriceCents: number;
  optionsPriceCents: number;
  accessoriesPriceCents: number;
  transportAndPrepCents: number;
  vatIncludedCents: number;
  totalEurCents: number;
  displayCurrency: CurrencyCode;
  displayTotalCents: number;
  conversionRate: number;
  conversionSource: string;
  conversionTimestamp: string;
  marketCode: MarketCode;
  commercialStatus: CommercialStatus;
  validUntil: string;
  warnings: string[];
}

export interface AcquisitionPlanScheduleItem {
  sequence: number;
  dueDate: string;
  amountCents: number;
  cumulativeCents: number;
  remainingCents: number;
}

export interface AcquisitionPlanCalculation {
  vehiclePriceCents: number;
  initialDepositCents: number;
  adminFeeCents: number;
  financedByPlanCents: number;
  installmentsCount: number;
  installmentAmountCents: number;
  frequency: 'monthly' | 'biweekly' | 'weekly';
  gracePeriodDays: number;
  currency: CurrencyCode;
  isBankCredit: false;
  legalDisclaimer: string;
  schedule: AcquisitionPlanScheduleItem[];
}

export interface MarketPoint {
  label: string;
  timestamp: string;
  priceUsd: number;
  volume: number;
}

export interface ValuationMilestone {
  dateLabel: string;
  stage: string;
  valuationBillionsUsd: number;
  note: string;
}

export interface SecFilingSummary {
  id: string;
  formType: string;
  filedAt: string;
  companyName: string;
  description: string;
  filingUrl: string;
}

export interface MarketAssetSnapshot {
  symbol: 'TSLA' | 'SPCX';
  companyName: string;
  exchange: 'NASDAQ';
  sectorLabel: string;
  currency: 'USD';
  priceUsd: number;
  previousCloseUsd: number;
  openUsd: number;
  dayHighUsd: number;
  dayLowUsd: number;
  changeUsd: number;
  changePct: number;
  volume: number;
  marketCapBillionsUsd: number;
  marketStatus: 'Ouvert' | 'Fermé (Hors séance)' | 'Différé (Référence)' | 'Temps réel (API)';
  isDelayed: boolean;
  delayNote: string;
  source: string;
  asOfIso: string;
  timezone: 'America/New_York';
  summary: string;
  financials: {
    period: string;
    revenueBillionsUsd: number;
    operatingIncomeBillionsUsd: number;
    netIncomeBillionsUsd: number;
    operatingMarginPct: number;
    freeCashFlowBillionsUsd: number;
    totalDebtBillionsUsd: number;
    operationalKpiLabel: string;
    operationalKpiValue: string;
    source: string;
  };
  valuationMilestones?: ValuationMilestone[];
  secFilings?: SecFilingSummary[];
  series: Record<'1D' | '1W' | '1M' | '3M' | '6M' | '1Y' | '5Y', MarketPoint[]>;
}

export type TslaMarketSnapshot = MarketAssetSnapshot;

export interface AcademyModule {
  id: number;
  title: string;
  durationMin: number;
  level: 'Débutant' | 'Intermédiaire';
  summary: string;
  keyTakeaways: string[];
  quizQuestion: string;
  quizOptions: string[];
  correctOptionIndex: number;
}

export interface SiteSettings {
  brandName: string;
  contactEmail: string;
  whatsappNumber: string;
  whatsappPrefill: string;
  supportPhone: string;
  supportHours: string;
  parisOfficeNote: string;
  investmentHeadline: string;
  investmentContactNote: string;
  legalNotice: string;
  cryptoWalletAddress: string;
  cryptoNetworkName: string;
  cryptoEthEurRate: number;
  updatedAt?: string;
}

export interface SystemIntegrationStatus {
  moduleKey: string;
  label: string;
  domain: 'Commerce' | 'Paiements' | 'Acquisition' | 'Investissement' | 'IA & Auth';
  mode: ModuleMode;
  details: string;
}

export interface CookieConsentPreferences {
  necessary: true;
  analytics: boolean;
  personalization: boolean;
  communication: boolean;
  version: string;
  updatedAt: string;
  consentId: string;
}

export type GdprRightType =
  | 'access'
  | 'rectification'
  | 'erasure'
  | 'portability'
  | 'restriction'
  | 'objection';

export type ChatHandlerMode = 'ai' | 'human';
export type ChatSessionStatus = 'ai_active' | 'escalated' | 'human_takeover' | 'blocked' | 'resolved';
export type ChatSenderType = 'user' | 'ai' | 'admin' | 'system';

export interface ChatSessionRecord {
  id: string;
  user_id?: string | null;
  visitor_name: string;
  visitor_email?: string | null;
  detected_language: string;
  site_language: string;
  current_page: string;
  assistant_mode: 'unified' | 'automotive' | 'financial';
  handler_mode: ChatHandlerMode;
  status: ChatSessionStatus;
  blocked_reason?: string | null;
  assigned_admin_id?: string | null;
  assigned_admin_email?: string | null;
  last_message_preview: string;
  last_message_at: string;
  created_at: string;
  updated_at: string;
}

export type ChatActionWidget =
  | {
      type: 'order_track';
      orderNumber: string;
      vehicleLabel: string;
      currentStep: number;
      totalSteps: number;
      stepLabel: string;
      status: string;
      targetUrl: string;
    }
  | {
      type: 'installment_pay';
      planNumber: string;
      installmentNumber: number;
      amountEur: number;
      amountEth: string;
      dueDate: string;
      targetUrl: string;
    }
  | {
      type: 'config_resume';
      modelName: string;
      totalPriceEur: number;
      targetUrl: string;
    }
  | {
      type: 'whatsapp_advisor';
      phoneNumber: string;
      label: string;
      prefilledMessage?: string;
    }
  | {
      type: 'link';
      label: string;
      path: string;
      description?: string;
    }
  | {
      type: 'admin_console';
      pendingOrdersCount: number;
      pendingPaymentsCount: number;
      escalatedChatsCount: number;
      targetUrl: string;
    }
  | {
      type: 'security_alert';
      alertType: 'private_key' | 'secret_refusal';
      title: string;
      message: string;
    }
  | {
      type: 'vehicle_context';
      modelId: string;
      slug: string;
      modelName: string;
      generation: string;
      year: number;
      imageUrl: string;
      minPriceEur: number;
      maxRangeKm: number;
      zeroToHundred: number;
      commercialStatus: string;
      deliveryEstimate: string;
      agentName: string;
      agentTitle: string;
    }
  | {
      type: 'plan_simulator';
      vehicleModel: string;
      vehicleSlug: string;
      vehiclePriceEur: number;
      ethEurRate: number;
      defaultDepositPct: number;
      defaultMonths: number;
    }
  | {
      type: 'market_flash';
      tslaPriceUsd: number;
      tslaChangePct: number;
      tslaMarketCapB: number;
      spacexValuationB: number;
      spacexCatalysts: string;
      tslaCatalysts: string;
      whatsappNumber: string;
      targetUrl: string;
    }
  | {
      type: 'dossier_switcher';
      plans: Array<{
        planNumber: string;
        vehicleLabel: string;
        totalEur: number;
        paidEur: number;
        remainingEur: number;
        frequency: string;
        nextDueDate?: string | null;
        nextAmountEur?: number | null;
        nextAmountEth?: string | null;
      }>;
      orders: Array<{
        orderNumber: string;
        vehicleLabel: string;
        currentStep: number;
        stepLabel: string;
        totalEur: number;
      }>;
    }
  | {
      type: 'share_converter';
      defaultAmountEur: number;
      defaultSymbol: 'TSLA' | 'SPCX';
      tslaPriceUsd: number;
      spcxPriceUsd: number;
      eurToUsdRate: number;
      whatsappNumber: string;
      whatsappPrefill: string;
      targetUrl: string;
    }
  | {
      type: 'valuation_deep_dive';
      symbol: 'TSLA' | 'SPCX';
      companyName: string;
      priceUsd: number;
      changePct: number;
      marketCapBillionsUsd: number;
      revenueBillionsUsd: number;
      operatingIncomeBillionsUsd: number;
      operatingMarginPct: number;
      freeCashFlowBillionsUsd: number;
      totalDebtBillionsUsd: number;
      operationalKpiLabel: string;
      operationalKpiValue: string;
      milestones: ValuationMilestone[];
      secFilings: SecFilingSummary[];
      targetUrl: string;
    };

export interface ChatMessageRecord {
  id: string;
  session_id: string;
  sender_type: ChatSenderType;
  sender_name: string;
  content: string;
  detected_language?: string | null;
  suggestions: string[];
  meta_note?: string | null;
  action_widget?: ChatActionWidget | null;
  is_blocked_warning: boolean;
  created_at: string;
}

export interface AdminNotificationRecord {
  id: string;
  session_id?: string | null;
  notification_type: 'chat_blocked' | 'human_requested' | 'insult_guard' | 'general';
  title: string;
  body: string;
  is_read: boolean;
  resolved_by?: string | null;
  created_at: string;
}

export interface RbacUserRecord {
  id: string;
  email: string;
  fullName: string;
  residenceCountry: string;
  roles: RbacRoleCode[];
  createdAt?: string | null;
}


