import type { CommercialStatus, CurrencyCode, LanguageCode, ModuleMode, OrderStatus } from '../../shared/types';
import { getBcp47Locale } from './i18n';

const RATES_FROM_EUR: Record<CurrencyCode, number> = {
  EUR: 1,
  USD: 1.08,
  GBP: 0.85,
  CHF: 0.94,
  CAD: 1.51,
  XOF: 655.957,
};

export function convertEurCents(eurCents: number, targetCurrency: CurrencyCode): number {
  const rate = RATES_FROM_EUR[targetCurrency] ?? 1;
  return Math.round(eurCents * rate);
}

export function formatMoneyCents(
  cents: number,
  currency: CurrencyCode = 'EUR',
  language: LanguageCode = 'fr',
): string {
  const value = cents / 100;
  const locale = getBcp47Locale(language);

  if (currency === 'XOF') {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(value))} FCFA`;
  }

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

const COMMERCIAL_EN: Record<CommercialStatus, string> = {
  available_immediately: 'In stock immediately',
  available_on_order: 'Available to order',
  sourcing: 'Sourcing in progress',
  pre_order: 'Pre-order open',
  in_transit: 'In transit',
  reserved: 'Reserved',
  sold: 'Sold',
  unavailable: 'Unavailable in EU',
  retired: 'Retired from catalog',
};

export function formatCommercialStatus(status: CommercialStatus, language: LanguageCode = 'fr'): string {
  const maps: Record<LanguageCode, Record<CommercialStatus, string>> = {
    fr: {
      available_immediately: 'Disponible immédiatement',
      available_on_order: 'Disponible sur commande',
      sourcing: 'En approvisionnement',
      pre_order: 'Réservation ouverte',
      in_transit: 'En transit',
      reserved: 'Réservé',
      sold: 'Vendu',
      unavailable: 'Non commercialisable en France',
      retired: 'Retiré du catalogue',
    },
    en: COMMERCIAL_EN,
    es: {
      available_immediately: 'Disponible de inmediato',
      available_on_order: 'Disponible bajo pedido',
      sourcing: 'En aprovisionamiento',
      pre_order: 'Reserva abierta',
      in_transit: 'En tránsito',
      reserved: 'Reservado',
      sold: 'Vendido',
      unavailable: 'No comercializable',
      retired: 'Retirado del catálogo',
    },
    pt: {
      available_immediately: 'Disponível imediatamente',
      available_on_order: 'Disponível sob encomenda',
      sourcing: 'Em aquisição',
      pre_order: 'Reserva aberta',
      in_transit: 'Em trânsito',
      reserved: 'Reservado',
      sold: 'Vendido',
      unavailable: 'Indisponível na região',
      retired: 'Retirado do catálogo',
    },
    de: {
      available_immediately: 'Sofort verfügbar',
      available_on_order: 'Auf Bestellung verfügbar',
      sourcing: 'In Beschaffung',
      pre_order: 'Vorbestellung offen',
      in_transit: 'Unterwegs',
      reserved: 'Reserviert',
      sold: 'Verkauft',
      unavailable: 'Nicht verfügbar',
      retired: 'Eingestellt',
    },
    it: {
      available_immediately: 'Disponibile subito',
      available_on_order: 'Disponibile su ordinazione',
      sourcing: 'In approvvigionamento',
      pre_order: 'Prenotazione aperta',
      in_transit: 'In transito',
      reserved: 'Riservato',
      sold: 'Venduto',
      unavailable: 'Non disponibile nell’UE',
      retired: 'Ritirato dal catalogo',
    },
    ar: {
      available_immediately: 'متوفر فوراً',
      available_on_order: 'متاح عند الطلب',
      sourcing: 'قيد التوريد',
      pre_order: 'الحجز المسبق مفتوح',
      in_transit: 'في الطريق',
      reserved: 'محجوز',
      sold: 'مباع',
      unavailable: 'غير متاح حالياً',
      retired: 'خارج الكتالوج',
    },
    sw: {
      available_immediately: 'Inapatikana mara moja',
      available_on_order: 'Inapatikana kwa agizo',
      sourcing: 'Katika upatikanaji',
      pre_order: 'Uhifadhi uko wazi',
      in_transit: 'Safarini',
      reserved: 'Imehifadhiwa',
      sold: 'Imeuzwa',
      unavailable: 'Haipatikani hapa',
      retired: 'Imeondolewa sokoni',
    },
    ha: {
      available_immediately: 'Akwai nan take',
      available_on_order: 'Ana iya yin oda',
      sourcing: 'Ana shigowa da shi',
      pre_order: 'An buɗe yin ajiya',
      in_transit: 'A kan hanya',
      reserved: 'An ajiye',
      sold: 'An sayar',
      unavailable: 'Ba ya samuwa a nan',
      retired: 'An cire daga kasuwa',
    },
    zh: {
      available_immediately: '现货即时交付',
      available_on_order: '支持定制预订',
      sourcing: '采购调拨中',
      pre_order: '开放优先预订',
      in_transit: '运输途中',
      reserved: '已预订',
      sold: '已售出',
      unavailable: '暂未在该地区上市',
      retired: '已停产下架',
    },
    ja: {
      available_immediately: '即納可能',
      available_on_order: '受注生産・注文可能',
      sourcing: '調達中',
      pre_order: '先行予約受付中',
      in_transit: '輸送中',
      reserved: '予約済み',
      sold: '成約済み',
      unavailable: '対象地域外',
      retired: '販売終了',
    },
    hi: {
      available_immediately: 'तुरंत उपलब्ध',
      available_on_order: 'ऑर्डर पर उपलब्ध',
      sourcing: 'आपूर्ति प्रक्रिया में',
      pre_order: 'प्री-ऑर्डर खुला है',
      in_transit: 'परिवहन में',
      reserved: 'आरक्षित',
      sold: 'बिक चुका है',
      unavailable: 'क्षेत्र में अनुपलब्ध',
      retired: 'कैटलॉग से हटाया गया',
    },
    mi: {
      available_immediately: 'Wātea ināianei tonu',
      available_on_order: 'Wātea mā te tono',
      sourcing: 'Kei te whakarite mai',
      pre_order: 'Tuwhera te rahui',
      in_transit: 'Kei te haere mai',
      reserved: 'Kua rahuitia',
      sold: 'Kua hokona',
      unavailable: 'Kāore i te wātea',
      retired: 'Kua tangohia',
    },
    fj: {
      available_immediately: 'Vakarau tu ena gauna qo',
      available_on_order: 'Rawa ni ota',
      sourcing: 'Vakarautaki tiko',
      pre_order: 'Dola tu na veitaqomaki',
      in_transit: 'Ena gaunisala',
      reserved: 'Maroroi tu',
      sold: 'Sa volitaki',
      unavailable: 'Sega ni vakarau',
      retired: 'Sa kau tani',
    },
    sm: {
      available_immediately: 'Maua i le taimi nei',
      available_on_order: 'Maua pe a oka',
      sourcing: 'O loʻo saunia',
      pre_order: 'Tatala le resitala muamua',
      in_transit: 'I le auala',
      reserved: 'Ua taofia',
      sold: 'Ua faʻatauina',
      unavailable: 'Le maua i lenei itulagi',
      retired: 'Ua aveese mai',
    },
  };
  return maps[language]?.[status] ?? maps.fr[status] ?? status;
}

export function formatOrderStatus(status: OrderStatus, language: LanguageCode = 'fr'): string {
  const frMap: Record<OrderStatus, string> = {
    draft: 'Brouillon',
    quote_sent: 'Devis envoyé',
    awaiting_payment: 'En attente de paiement',
    payment_confirmed: 'Paiement confirmé',
    in_validation: 'En validation',
    confirmed: 'Confirmée',
    sourcing: 'Approvisionnement',
    in_transit: 'En transit',
    preparing: 'En préparation',
    ready_for_delivery: 'Prête à livrer',
    delivered: 'Livrée',
    cancelled: 'Annulée',
    refund_in_progress: 'Remboursement en cours',
    refunded: 'Remboursée',
    disputed: 'Litige',
  };
  const enMap: Record<OrderStatus, string> = {
    draft: 'Draft',
    quote_sent: 'Quote sent',
    awaiting_payment: 'Awaiting payment',
    payment_confirmed: 'Payment confirmed',
    in_validation: 'In validation',
    confirmed: 'Confirmed',
    sourcing: 'Sourcing',
    in_transit: 'In transit',
    preparing: 'Preparing',
    ready_for_delivery: 'Ready for delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    refund_in_progress: 'Refund in progress',
    refunded: 'Refunded',
    disputed: 'Disputed',
  };
  if (language === 'fr') return frMap[status] ?? status;
  return enMap[status] ?? frMap[status] ?? status;
}

export function formatModuleMode(mode: ModuleMode, language: LanguageCode = 'fr'): string {
  const frMap: Record<ModuleMode, string> = {
    production: 'Opérationnel',
    sandbox: 'Standard',
    demonstration: 'Démonstration',
    pending: 'Configuration requise',
    disabled: 'Désactivé',
  };
  const enMap: Record<ModuleMode, string> = {
    production: 'Operational',
    sandbox: 'Standard',
    demonstration: 'Demonstration',
    pending: 'Setup required',
    disabled: 'Disabled',
  };
  return (language === 'fr' ? frMap : enMap)[mode] ?? mode;
}
