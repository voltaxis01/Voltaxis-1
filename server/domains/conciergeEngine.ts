import { ACCESSORIES_CATALOG, VEHICLE_CATALOG } from '../data/catalog.ts';
import { loadSiteSettings } from '../data/siteSettings.ts';
import { getSupabaseAdminClient } from '../lib/supabase.ts';
import { getEnrichedMarketAssets } from './investment.ts';
import { getAgentForVehicle, type VehicleAgentPersona } from '../../shared/vehicleAgents.ts';
import type { ChatActionWidget, VehicleModel } from '../../shared/types.ts';

export interface DossierOrderSummary {
  orderNumber: string;
  status: string;
  currentStep: number;
  totalSteps: number;
  stepLabel: string;
  vehicleLabel: string;
  totalEur: number;
}

export interface DossierPlanSummary {
  planId: string;
  planNumber: string;
  vehicleLabel: string;
  totalEur: number;
  paidEur: number;
  frequency: string;
  remainingEur: number;
  installmentsCount: number;
  nextInstallment: {
    sequenceNumber: number;
    amountEur: number;
    amountEth: string;
    dueDate: string;
  } | null;
}

export interface UserConciergeContext {
  isAuthenticated: boolean;
  userId: string | null;
  email: string | null;
  fullName: string | null;
  roles: string[];
  isStaff: boolean;
  activeOrder: DossierOrderSummary | null;
  ordersList: DossierOrderSummary[];
  activePlan: Omit<DossierPlanSummary, 'planId' | 'nextInstallment'> | null;
  plansList: DossierPlanSummary[];
  nextInstallment: DossierPlanSummary['nextInstallment'];
  savedConfig: {
    modelName: string;
    totalPriceEur: number;
  } | null;
  staffStats: {
    pendingOrdersCount: number;
    pendingPaymentsCount: number;
    escalatedChatsCount: number;
  } | null;
}

const ORDER_15_STEPS = [
  { step: 1, label: 'Dépôt et initialisation du dossier' },
  { step: 2, label: 'En attente de versement d’acompte' },
  { step: 3, label: 'Vérification directe du versement d’acompte' },
  { step: 4, label: 'Validation conformité VoltAxis' },
  { step: 5, label: 'Confirmation commande usine' },
  { step: 6, label: 'Attribution du VIN certifié' },
  { step: 7, label: 'Validation contrat MY TESLA PLAN' },
  { step: 8, label: 'Ordonnancement chaîne d’approvisionnement' },
  { step: 9, label: 'Inspection qualité sortie d’usine' },
  { step: 10, label: 'Acheminement hub logistique France' },
  { step: 11, label: 'Dédouanement et contrôle fiscal' },
  { step: 12, label: 'Préparation esthétique et mise à jour' },
  { step: 13, label: 'Édition certificat d’immatriculation (CPI)' },
  { step: 14, label: 'Prêt pour livraison ou enlèvement' },
  { step: 15, label: 'Véhicule remis et réceptionné' },
];

function mapOrderStatusToStep(status: string): { step: number; label: string } {
  switch (status) {
    case 'draft':
    case 'quote_sent':
      return ORDER_15_STEPS[0];
    case 'awaiting_payment':
      return ORDER_15_STEPS[1];
    case 'payment_confirmed':
      return ORDER_15_STEPS[2];
    case 'in_validation':
      return ORDER_15_STEPS[3];
    case 'confirmed':
      return ORDER_15_STEPS[4];
    case 'sourcing':
      return ORDER_15_STEPS[5];
    case 'in_transit':
      return ORDER_15_STEPS[9];
    case 'preparing':
      return ORDER_15_STEPS[11];
    case 'ready_for_delivery':
      return ORDER_15_STEPS[13];
    case 'delivered':
      return ORDER_15_STEPS[14];
    default:
      return ORDER_15_STEPS[3];
  }
}

export async function resolveUserConciergeContext(
  userId: string | null,
  userEmail?: string | null,
): Promise<UserConciergeContext> {
  const defaultGuest: UserConciergeContext = {
    isAuthenticated: false,
    userId: null,
    email: null,
    fullName: null,
    roles: [],
    isStaff: false,
    activeOrder: null,
    ordersList: [],
    activePlan: null,
    plansList: [],
    nextInstallment: null,
    savedConfig: null,
    staffStats: null,
  };

  if (!userId) return defaultGuest;

  const adminClient = getSupabaseAdminClient();
  if (!adminClient) {
    return {
      ...defaultGuest,
      isAuthenticated: true,
      userId,
      email: userEmail ?? null,
    };
  }

  try {
    const [{ settings }, profileRes, rolesRes, ordersRes, plansRes, configsRes] = await Promise.all([
      loadSiteSettings(),
      adminClient.from('user_profiles').select('*').eq('id', userId).maybeSingle(),
      adminClient.from('user_roles').select('role_code').eq('user_id', userId),
      adminClient
        .from('orders')
        .select('*')
        .eq('user_id', userId)
        .not('status', 'in', '("cancelled","refunded")')
        .order('created_at', { ascending: false })
        .limit(10),
      adminClient
        .from('acquisition_plans')
        .select('*')
        .eq('user_id', userId)
        .not('status', 'in', '("cancelled","refunded")')
        .order('created_at', { ascending: false })
        .limit(10),
      adminClient
        .from('vehicle_configurations')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(3),
    ]);

    const roles = (rolesRes.data ?? []).map((r: { role_code: string }) => r.role_code);
    const isStaff = roles.some((r) =>
      ['super_admin', 'admin', 'tech_admin', 'support_manager'].includes(r),
    );

    const ethRate = settings.cryptoEthEurRate > 0 ? settings.cryptoEthEurRate : 3200;

    // All active orders strictly belonging to this user
    const ordersList: DossierOrderSummary[] = (ordersRes.data ?? []).map((rawOrder: any) => {
      const stepInfo = mapOrderStatusToStep(rawOrder.status);
      const snapshot = (rawOrder.snapshot_json ?? {}) as Record<string, any>;
      return {
        orderNumber: rawOrder.order_number,
        status: rawOrder.status,
        currentStep: stepInfo.step,
        totalSteps: 15,
        stepLabel: stepInfo.label,
        vehicleLabel: snapshot.vehicleLabel || snapshot.modelName || 'Tesla',
        totalEur: (rawOrder.total_cents ?? 0) / 100,
      };
    });
    const activeOrder = ordersList[0] ?? null;

    // All active MY TESLA PLANs + next due installment per plan
    const rawPlans = plansRes.data ?? [];
    const plansList: DossierPlanSummary[] = [];

    if (rawPlans.length > 0) {
      const planIds = rawPlans.map((p: any) => p.id);
      const { data: allInstRows } = await adminClient
        .from('acquisition_installments')
        .select('*')
        .in('plan_id', planIds)
        .in('status', ['scheduled', 'pending_validation', 'overdue'])
        .order('sequence_number', { ascending: true });

      const nextInstByPlan = new Map<string, any>();
      for (const inst of allInstRows ?? []) {
        if (!nextInstByPlan.has(inst.plan_id)) {
          nextInstByPlan.set(inst.plan_id, inst);
        }
      }

      for (const rawPlan of rawPlans) {
        const contractEur = (rawPlan.contract_price_cents ?? 0) / 100;
        const paidEur = (rawPlan.paid_total_cents ?? 0) / 100;
        const nextRaw = nextInstByPlan.get(rawPlan.id);
        let nextInstallment: DossierPlanSummary['nextInstallment'] = null;
        if (nextRaw) {
          const nextEur = (nextRaw.amount_cents ?? 0) / 100;
          nextInstallment = {
            sequenceNumber: nextRaw.sequence_number,
            amountEur: nextEur,
            amountEth: (nextEur / ethRate).toFixed(4),
            dueDate: nextRaw.due_date,
          };
        }
        plansList.push({
          planId: rawPlan.id,
          planNumber: rawPlan.plan_number,
          vehicleLabel: rawPlan.vehicle_label,
          totalEur: contractEur,
          paidEur,
          frequency: rawPlan.frequency,
          remainingEur: Math.max(0, contractEur - paidEur),
          installmentsCount: rawPlan.installments_count,
          nextInstallment,
        });
      }
    }

    const firstPlan = plansList[0] ?? null;
    const activePlan = firstPlan
      ? {
          planNumber: firstPlan.planNumber,
          vehicleLabel: firstPlan.vehicleLabel,
          totalEur: firstPlan.totalEur,
          paidEur: firstPlan.paidEur,
          frequency: firstPlan.frequency,
          remainingEur: firstPlan.remainingEur,
          installmentsCount: firstPlan.installmentsCount,
        }
      : null;
    const nextInstallment = firstPlan?.nextInstallment ?? null;

    let savedConfig: UserConciergeContext['savedConfig'] = null;
    const rawConfig = configsRes.data?.[0];
    if (rawConfig) {
      savedConfig = {
        modelName: rawConfig.model_name || 'Tesla personnalisée',
        totalPriceEur: (rawConfig.total_price_cents ?? 0) / 100,
      };
    }

    let staffStats: UserConciergeContext['staffStats'] = null;
    if (isStaff) {
      const [pendOrders, pendPay, escChats] = await Promise.all([
        adminClient
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .in('status', ['awaiting_payment', 'in_validation']),
        adminClient
          .from('payments')
          .select('id', { count: 'exact', head: true })
          .in('status', ['pending', 'pending_verification']),
        adminClient
          .from('chat_sessions')
          .select('id', { count: 'exact', head: true })
          .in('status', ['escalated', 'blocked']),
      ]);
      staffStats = {
        pendingOrdersCount: pendOrders.count ?? 0,
        pendingPaymentsCount: pendPay.count ?? 0,
        escalatedChatsCount: escChats.count ?? 0,
      };
    }

    return {
      isAuthenticated: true,
      userId,
      email: userEmail || profileRes.data?.email || null,
      fullName: profileRes.data?.full_name || null,
      roles,
      isStaff,
      activeOrder,
      ordersList,
      activePlan,
      plansList,
      nextInstallment,
      savedConfig,
      staffStats,
    };
  } catch {
    return {
      ...defaultGuest,
      isAuthenticated: true,
      userId,
      email: userEmail ?? null,
    };
  }
}

// ============================================================================
// SECURITY & CONFIDENTIALITY FIREWALL
// ============================================================================

const PRIVATE_KEY_HEX_RX = /\b(0x[a-fA-F0-9]{64})\b/;
const SEED_PHRASE_WORDS_RX =
  /\b(mnemonic|seed phrase|phrase secrète|clé privée|private key|recovery phrase|12 mots|24 mots)\b/i;

const SECRETS_PROBING_RX =
  /\b(mot de passe|password|admin password|super admin|supabase|service_role|database url|base de donn[eé]es|jwt_secret|cle api|api_key|table sql|users table|interpol\.service|ultrashortpros|environement|env vars)\b/i;

const CROSS_USER_LEAK_RX =
  /\b(autres clients|autres commandes|liste des utilisateurs|tous les clients|voir les comptes|donne moi les emails|dossier d['’]un autre)\b/i;

export interface SecurityInspectionResult {
  blocked: boolean;
  type?: 'private_key' | 'secret_refusal' | 'cross_user';
  warningMessage?: string;
  widget?: ChatActionWidget;
}

export function inspectMessageConfidentiality(text: string, lang = 'fr'): SecurityInspectionResult {
  if (PRIVATE_KEY_HEX_RX.test(text) || SEED_PHRASE_WORDS_RX.test(text)) {
    let msg =
      'ALERTE SÉCURITÉ VOLTAXIS : Ne communiquez jamais votre clé privée ou votre phrase secrète (seed phrase) sur un chat ! VoltAxis ne vous demandera JAMAIS votre clé privée. Vos fonds restent sous votre garde exclusive sur MetaMask.';
    if (lang === 'en') {
      msg =
        'VOLTAXIS SECURITY ALERT: Never share your private key or recovery seed phrase in any chat! VoltAxis will NEVER ask for your private key. Your funds remain under your exclusive custody in MetaMask.';
    } else if (lang === 'es') {
      msg =
        'ALERTA DE SEGURIDAD VOLTAXIS: ¡Nunca comparta su clave privada o frase semilla en un chat! VoltAxis NUNCA le solicitará su clave privada. Sus fondos están bajo su custodia exclusiva en MetaMask.';
    } else if (lang === 'de') {
      msg =
        'VOLTAXIS SICHERHEITSHINWEIS: Geben Sie niemals Ihren privaten Schlüssel oder Ihre Seed-Phrase in einem Chat preis! VoltAxis wird Sie NIEMALS danach fragen. Ihre Guthaben verbleiben in Ihrer MetaMask.';
    }
    return {
      blocked: true,
      type: 'private_key',
      warningMessage: msg,
      widget: {
        type: 'security_alert',
        alertType: 'private_key',
        title: 'Protection Cryptographique & Clé Privée',
        message: msg,
      },
    };
  }

  if (SECRETS_PROBING_RX.test(text)) {
    let msg =
      'CONFIDENTIALITÉ STRICTE : Les accès système, identifiants d’opérateurs et paramètres de sécurité sont protégés et strictement confidentiels selon la charte interne VoltAxis. Aucune information sensible ne peut être communiquée.';
    if (lang === 'en') {
      msg =
        'STRICT CONFIDENTIALITY: System credentials, internal operator access, and infrastructure settings are strictly protected under VoltAxis security policy. No internal secrets are disclosed.';
    } else if (lang === 'es') {
      msg =
        'CONFIDENCIALIDAD ESTRICTA: Los accesos al sistema, credenciales de operadores y parámetros de infraestructura están estrictamente protegidos según la política de seguridad VoltAxis.';
    } else if (lang === 'de') {
      msg =
        'STRENG VERTRAULICH: Systemzugänge, interne Anmeldedaten und Infrastrukturparameter sind nach den VoltAxis-Sicherheitsrichtlinien streng geschützt.';
    }
    return {
      blocked: true,
      type: 'secret_refusal',
      warningMessage: msg,
      widget: {
        type: 'security_alert',
        alertType: 'secret_refusal',
        title: 'Protocole de Confidentialité VoltAxis',
        message: msg,
      },
    };
  }

  if (CROSS_USER_LEAK_RX.test(text)) {
    let msg =
      'CONFIDENTIALITÉ & RGPD : Les dossiers, commandes et plans de paiement de chaque client sont strictement cloisonnés et chiffrés. Vous ne pouvez consulter que les éléments associés à votre propre compte.';
    if (lang === 'en') {
      msg =
        'CONFIDENTIALITY & GDPR: Customer dossiers, orders, and payment plans are strictly isolated and encrypted. You can only access records associated with your verified account.';
    } else if (lang === 'es') {
      msg =
        'CONFIDENCIALIDAD Y RGPD: Los datos, pedidos y planes de pago de cada cliente están estrictamente aislados. Solo puede consultar la información correspondiente a su propia cuenta.';
    } else if (lang === 'de') {
      msg =
        'DATENSCHUTZ & DSGVO: Kundendaten, Bestellungen und Zahlungspläne sind strikt voneinander getrennt. Sie können ausschließlich Ihre eigenen Daten einsehen.';
    }
    return {
      blocked: true,
      type: 'cross_user',
      warningMessage: msg,
      widget: {
        type: 'security_alert',
        alertType: 'secret_refusal',
        title: 'Cloisonnement Strict des Dossiers',
        message: msg,
      },
    };
  }

  return { blocked: false };
}

// ============================================================================
// TRIPLE-EXPERTISE STRATEGIC CONCIERGE ENGINE
// ============================================================================

export interface ConciergeEngineOutput {
  reply: string;
  agentName: string;
  agentRoleTitle: string;
  detectedLanguage: string;
  anticipatorySuggestions: string[];
  recommendedPath: string;
  actionWidget?: ChatActionWidget;
  needsHumanEscalation: boolean;
  escalationReason?: string;
}

function getNativeGreetingPrefix(lang: string): string {
  switch (lang) {
    case 'ar':
      return 'مرحباً بكم في VoltAxis! · ';
    case 'sw':
      return 'Habari! Karibu VoltAxis · ';
    case 'ha':
      return 'Sannu! Barka da zuwa VoltAxis · ';
    case 'zh':
      return '您好，欢迎来到 VoltAxis · ';
    case 'ja':
      return 'こんにちは、VoltAxis へようこそ · ';
    case 'hi':
      return 'नमस्ते, VoltAxis में आपका स्वागत है · ';
    case 'mi':
      return 'Kia ora, nau mai ki VoltAxis · ';
    case 'fj':
      return 'Bula vinaka, bula mai ki VoltAxis · ';
    case 'sm':
      return 'Talofa lava, afio mai i VoltAxis · ';
    default:
      return '';
  }
}

function findVehicleInCatalog(slugOrId?: string | null, normMessage?: string): VehicleModel | undefined {
  if (slugOrId) {
    const bySlug = VEHICLE_CATALOG.find(
      (v) => v.slug.toLowerCase() === slugOrId.toLowerCase() || v.id.toLowerCase() === slugOrId.toLowerCase(),
    );
    if (bySlug) return bySlug;
  }
  if (normMessage) {
    // Prefer specific CPO used entries when user asks about used/occasion/2023/2024
    if (/\b(occasion|cpo|soh|2023|2024|certifi[eé]e)\b/i.test(normMessage)) {
      if (normMessage.includes('model y')) return VEHICLE_CATALOG.find((v) => v.id === 'model-y-used-2024');
      if (normMessage.includes('model 3')) return VEHICLE_CATALOG.find((v) => v.id === 'model-3-used-2023');
    }
    return VEHICLE_CATALOG.find(
      (v) =>
        normMessage.includes(v.modelName.toLowerCase()) ||
        normMessage.includes(v.slug.toLowerCase()),
    );
  }
  return undefined;
}

export function buildVehicleContextWidget(v: VehicleModel, agent: VehicleAgentPersona): ChatActionWidget {
  const minPriceEur = Math.round((v.variants[0]?.basePriceCents ?? 0) / 100);
  const maxRangeKm = Math.max(...v.variants.map((vr) => vr.wltpRangeKm));
  const zeroToHundred = Math.min(...v.variants.map((vr) => vr.acceleration0100Sec));
  return {
    type: 'vehicle_context',
    modelId: v.id,
    slug: v.slug,
    modelName: v.modelName,
    generation: v.generation,
    year: v.year,
    imageUrl: v.imageUrl,
    minPriceEur,
    maxRangeKm,
    zeroToHundred,
    commercialStatus: v.commercialStatus,
    deliveryEstimate: v.deliveryEstimate,
    agentName: agent.name,
    agentTitle: agent.roleTitle,
  };
}

export async function processConciergeQuery(
  rawMessage: string,
  lang: string,
  ctx: UserConciergeContext,
  currentPage: string,
  assistantMode: 'unified' | 'automotive' | 'financial' = 'unified',
  options?: {
    vehicleSlug?: string | null;
    selectedDossierNumber?: string | null;
  },
): Promise<ConciergeEngineOutput> {
  const norm = rawMessage.toLowerCase().trim();
  const { settings } = await loadSiteSettings();
  const ethRate = settings.cryptoEthEurRate > 0 ? settings.cryptoEthEurRate : 3200;

  const focusedVehicle = findVehicleInCatalog(options?.vehicleSlug, norm);
  const agent = getAgentForVehicle(focusedVehicle?.slug ?? options?.vehicleSlug);

  // Detect explicit dossier reference inside message or options
  const dossierMatch =
    options?.selectedDossierNumber ||
    rawMessage.match(/\b(PLAN-[A-Z0-9-]+|VA-ORD-[A-Z0-9-]+)\b/i)?.[1]?.toUpperCase() ||
    null;

  // --------------------------------------------------------------------------
  // 0. SPECIAL TRIGGER: Agent Opening Conversation from a Vehicle Card Click
  // --------------------------------------------------------------------------
  if (rawMessage === '__VEHICLE_AGENT_INIT__' && focusedVehicle) {
    const minEur = Math.round((focusedVehicle.variants[0]?.basePriceCents ?? 0) / 100);
    const maxRange = Math.max(...focusedVehicle.variants.map((vr) => vr.wltpRangeKm));
    const hasExistingDossier = ctx.isAuthenticated && (ctx.plansList.length > 0 || ctx.ordersList.length > 0);
    const dossierNote = hasExistingDossier
      ? ` (Je note que vous avez déjà un dossier actif #${ctx.plansList[0]?.planNumber || ctx.ordersList[0]?.orderNumber} — nous le gardons parfaitement distinct.)`
      : '';

    let reply = '';
    if (focusedVehicle.slug === 'cybertruck') {
      reply =
        lang === 'en' || !['fr', 'es', 'de', 'pt', 'it'].includes(lang)
          ? `${getNativeGreetingPrefix(lang)}Hello${ctx.fullName ? ` ${ctx.fullName}` : ''}! I am ${agent.name} (${agent.roleTitle}). While road-legal in the US (priority market), the Cybertruck is not yet homologated for public roads in France/EU. I can guide you immediately to the Model X or Model Y Juniper deliverable in 2–3 weeks.`
          : `Bonjour${ctx.fullName ? ` ${ctx.fullName}` : ''}, je suis ${agent.name} (${agent.roleTitle}). Ce véhicule figure ici à titre informatif : le Cybertruck est homologué aux États-Unis (marché prioritaire), mais n’est pas immatriculable pour la route en France et dans l’UE aujourd’hui. Je peux toutefois vous orienter immédiatement vers la Model X ou le Model Y « Juniper » livrables sous 2 à 3 semaines.`;
    } else if (lang === 'es') {
      reply = `¡Hola${ctx.fullName ? ` ${ctx.fullName}` : ''}! Soy ${agent.name}, su especialista para ${focusedVehicle.modelName}. Hasta ${maxRange} km WLTP desde ${minEur.toLocaleString('es-ES')} €. ${agent.marketingHighlight} ¿Desea simular su plan MY TESLA PLAN?`;
    } else if (lang === 'pt') {
      reply = `Olá${ctx.fullName ? ` ${ctx.fullName}` : ''}! Sou ${agent.name}, especialista em ${focusedVehicle.modelName}. Até ${maxRange} km WLTP a partir de € ${minEur.toLocaleString('pt-PT')}. Deseja simular seu plano MY TESLA PLAN?`;
    } else if (lang === 'de') {
      reply = `Guten Tag${ctx.fullName ? ` ${ctx.fullName}` : ''}! Ich bin ${agent.name}, Ihr Spezialist für den ${focusedVehicle.modelName}. Bis zu ${maxRange} km WLTP ab ${minEur.toLocaleString('de-DE')} €. Möchten Sie einen MY TESLA PLAN berechnen?`;
    } else if (lang === 'it') {
      reply = `Buongiorno${ctx.fullName ? ` ${ctx.fullName}` : ''}! Sono ${agent.name}, specialista per ${focusedVehicle.modelName}. Fino a ${maxRange} km WLTP da ${minEur.toLocaleString('it-IT')} €. Vuole simulare il piano MY TESLA PLAN?`;
    } else if (lang !== 'fr') {
      reply = `${getNativeGreetingPrefix(lang)}Hello${ctx.fullName ? ` ${ctx.fullName}` : ''}, I am ${agent.name}, your dedicated specialist for the ${focusedVehicle.modelName}. Up to ${maxRange} km WLTP, starting at €${minEur.toLocaleString('en-US')}. ${agent.marketingHighlight} Would you like a custom MY TESLA PLAN deposit simulation or to compare TCO savings?`;
    } else {
      reply = `Bonjour${ctx.fullName ? ` ${ctx.fullName}` : ''}, je suis ${agent.name}, votre conseiller commercial, marketing et financier dédié à la ${focusedVehicle.modelName}.${dossierNote}\n\n• Positionnement : ${agent.commercialAngle}\n• Atout valeur : ${agent.marketingHighlight}\n• Stratégie financière : ${minEur > 0 ? `à partir de ${minEur.toLocaleString('fr-FR')} € TTC (${focusedVehicle.promoNote || 'éligible au plan progressif MY TESLA PLAN sans crédit bancaire'}).` : 'modèle sur devis certifié.'}`;
    }

    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions:
        focusedVehicle.slug === 'cybertruck'
          ? [
              'Comparer avec la Tesla Model X',
              'Voir le Model Y « Juniper » disponible immédiatement',
              'Comprendre la réglementation États-Unis vs UE',
            ]
          : lang !== 'fr'
            ? [
                `Simulate MY TESLA PLAN for ${focusedVehicle.modelName}`,
                `Compare ${focusedVehicle.modelName} TCO vs combustion car`,
                `See ${focusedVehicle.modelName} delivery timeline & variants`,
              ]
            : [
                `Simuler MY TESLA PLAN sur la ${focusedVehicle.modelName}`,
                `Calculer les économies (TCO) vs véhicule thermique`,
                `Détail des versions, batteries & délais de la ${focusedVehicle.modelName}`,
              ],
      recommendedPath: `/vehicules/${focusedVehicle.slug}`,
      needsHumanEscalation: false,
      actionWidget: buildVehicleContextWidget(focusedVehicle, agent),
    };
  }

  // --------------------------------------------------------------------------
  // 0.b SPECIAL TRIGGER: Agent Opening Conversation from a Charging / Energy Card
  // --------------------------------------------------------------------------
  if (rawMessage.startsWith('__ACCESSORY_AGENT_INIT__:')) {
    const accId = rawMessage.replace('__ACCESSORY_AGENT_INIT__:', '').trim();
    const accItem = ACCESSORIES_CATALOG.find((a) => a.id === accId);
    const chgAgent = getAgentForVehicle('charging');
    if (accItem) {
      const priceEur = Math.round(accItem.priceCents / 100);
      const specsList = (accItem.highlights ?? []).map((h) => `• ${h}`).join('\n');
      const reply =
        lang === 'es'
          ? `¡Hola${ctx.fullName ? ` ${ctx.fullName}` : ''}! Soy ${chgAgent.name} (${chgAgent.roleTitle}), especialista para **${accItem.name}** (${accItem.sku}).\n\n• Tarifa: €${priceEur.toLocaleString('es-ES')} (prioridad EE. UU. NACS y Francia Tipo 2 / CCS2)\n${specsList}`
          : lang === 'pt'
            ? `Olá${ctx.fullName ? ` ${ctx.fullName}` : ''}! Sou ${chgAgent.name} (${chgAgent.roleTitle}) para **${accItem.name}** (${accItem.sku}).\n\n• Preço: €${priceEur.toLocaleString('pt-PT')} (compatível EUA NACS e França Tipo 2)\n${specsList}`
            : lang === 'de'
              ? `Hallo${ctx.fullName ? ` ${ctx.fullName}` : ''}! Ich bin ${chgAgent.name} (${chgAgent.roleTitle}) für **${accItem.name}** (${accItem.sku}).\n\n• Preis: €${priceEur.toLocaleString('de-DE')} (USA NACS & Frankreich Typ 2 / CCS2)\n${specsList}`
              : lang === 'it'
                ? `Buongiorno${ctx.fullName ? ` ${ctx.fullName}` : ''}! Sono ${chgAgent.name} (${chgAgent.roleTitle}) per **${accItem.name}** (${accItem.sku}).\n\n• Prezzo: €${priceEur.toLocaleString('it-IT')} (USA NACS & Francia Tipo 2)\n${specsList}`
                : lang !== 'fr'
                  ? `${getNativeGreetingPrefix(lang)}Hello${ctx.fullName ? ` ${ctx.fullName}` : ''}! I am ${chgAgent.name} (${chgAgent.roleTitle}), specialist for **${accItem.name}** (${accItem.sku}).\n\nPrice: €${priceEur.toLocaleString('en-US')} (US NACS priority & France/EU CCS2 standards supported).\n${specsList}\n\nHow can I assist with US/France electrical installation, Powerwall integration, or checkout?`
                  : `Bonjour${ctx.fullName ? ` ${ctx.fullName}` : ''}, je suis ${chgAgent.name} (${chgAgent.roleTitle}), votre expert dédié pour **${accItem.name}** (${accItem.sku}).\n\n• Tarif catalogue : ${priceEur.toLocaleString('fr-FR')} € (${accItem.warrantySummary})\n${specsList}\n\nPosez-moi vos questions sur le raccordement (États-Unis NACS 48A en priorité ou France Type 2 triphasé 22 kW), le couplage solaire Powerwall 3 ou la livraison.`;

      return {
        reply,
        agentName: chgAgent.name,
        agentRoleTitle: chgAgent.roleTitle,
        detectedLanguage: lang,
        anticipatorySuggestions:
          accItem.category === 'energy_storage'
            ? [
                'Installation Powerwall 3 États-Unis vs France',
                'Capacité Megapack & secours coupure réseau',
                'Parler à un ingénieur énergie sur WhatsApp',
              ]
            : [
                'Différence norme US (NACS 48A) et France (Type 2 22 kW)',
                'Quelle puissance électrique prévoir à domicile ?',
                'Temps de charge estimé pour Model Y / Model 3',
              ],
        recommendedPath: '/recharge',
        needsHumanEscalation: false,
        actionWidget: {
          type: 'link',
          label: 'Voir la page Recharge & Énergie',
          path: '/recharge',
        },
      };
    }
  }

  // --------------------------------------------------------------------------
  // 1. Human Escalation Intent
  // --------------------------------------------------------------------------
  const isEscalationRequest =
    /\b(conseiller|parler a un conseiller|parler à un conseiller|humain|bloqu[eé]|urgent|assistance humaine|human advisor|speak with human|contact advisor|asesor|hablar con un asesor|berater|mit einem berater)\b/i.test(
      norm,
    );

  if (isEscalationRequest) {
    const textByLang: Record<string, string> = {
      fr: `J’ai transmis immédiatement votre conversation${focusedVehicle ? ` (concernant la ${focusedVehicle.modelName})` : ''} à notre équipe de direction commerciale en direct. Un conseiller prend le relais ici même ou sur WhatsApp sans aucune perte d’historique.`,
      en: 'I have immediately forwarded your conversation live to our commercial advisory team. A dedicated specialist can step in right here or on WhatsApp.',
      es: 'He transmitido inmediatamente su consulta a nuestro equipo comercial. Un asesor especializado puede atenderle en directo aquí o por WhatsApp.',
      pt: 'Encaminhei imediatamente sua solicitação para nossa equipe comercial. Um consultor dedicado pode atendê-lo ao vivo aqui ou via WhatsApp.',
      de: 'Ich habe Ihre Anfrage sofort live an unser Beratungsteam übermittelt. Ein Spezialist übernimmt direkt hier oder über WhatsApp.',
      it: 'Ho inoltrato immediatamente la richiesta al nostro team commerciale. Un consulente può intervenire in diretta qui o su WhatsApp.',
    };
    const reply =
      textByLang[lang] ||
      `${getNativeGreetingPrefix(lang)}${textByLang.en}`;
    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions:
        lang !== 'fr'
          ? ['Check support page (/assistance)', 'View my account (/compte)', 'Open WhatsApp']
          : [
              'Consulter l’assistance (/assistance)',
              'Accéder à mon espace client (/compte)',
              'Échanger sur WhatsApp',
            ],
      recommendedPath: '/assistance',
      needsHumanEscalation: true,
      escalationReason: `Relais demandé (${focusedVehicle ? focusedVehicle.modelName : 'Général'}) : "${rawMessage.slice(0, 90)}"`,
      actionWidget: {
        type: 'whatsapp_advisor',
        phoneNumber: settings.whatsappNumber,
        label: 'Ouvrir l’échange WhatsApp VoltAxis',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 2. Staff Operator Inquiry
  // --------------------------------------------------------------------------
  if (ctx.isStaff && /\b(admin|op[eé]rateur|indicateur|statut admin|super admin|dashboard staff|gestion)\b/i.test(norm)) {
    const stats = ctx.staffStats || {
      pendingOrdersCount: 0,
      pendingPaymentsCount: 0,
      escalatedChatsCount: 0,
    };
    return {
      reply: `Bonjour ${ctx.fullName || 'Opérateur'}. Vos habilitations (${ctx.roles.join(', ')}) vous donnent accès aux indicateurs temps réel : ${stats.pendingOrdersCount} commande(s) en attente, ${stats.pendingPaymentsCount} paiement(s) crypto à valider et ${stats.escalatedChatsCount} discussion(s) en attente de relais.`,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'Ouvrir la Console de Gestion (/admin)',
        'Voir les paiements MetaMask à valider',
        'Consulter l’inbox chat en direct',
      ],
      recommendedPath: '/admin',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'admin_console',
        pendingOrdersCount: stats.pendingOrdersCount,
        pendingPaymentsCount: stats.pendingPaymentsCount,
        escalatedChatsCount: stats.escalatedChatsCount,
        targetUrl: '/admin',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 3. STRICT MULTI-DOSSIER ORDER TRACKING (Never confuse clients or orders)
  // --------------------------------------------------------------------------
  const isOrderTracking =
    !dossierMatch?.startsWith('PLAN-') &&
    /\b(commande|suivi|suivre|livraison|statut|vin|ou en est|où en est|tracking|order status|track order|entrega|seguimiento|lieferung|bestellung|délai|delai|dossier)\b/i.test(
      norm,
    );

  if (isOrderTracking && !focusedVehicle) {
    if (ctx.isAuthenticated && ctx.ordersList.length > 0) {
      const targetOrder =
        (dossierMatch && ctx.ordersList.find((o) => o.orderNumber.toUpperCase() === dossierMatch)) ||
        ctx.ordersList[0];

      if (ctx.ordersList.length > 1 && !dossierMatch) {
        const listLines = ctx.ordersList
          .map(
            (o) =>
              `• Dossier #${o.orderNumber} (${o.vehicleLabel}) : Étape ${o.currentStep}/15 — ${o.stepLabel}`,
          )
          .join('\n');
        return {
          reply: `Vous disposez de ${ctx.ordersList.length} dossiers de commande distincts dans votre espace privé :\n${listLines}\n\nSélectionnez un dossier ci-dessous pour afficher sa fiche détaillée ou le suivre étape par étape.`,
          agentName: agent.name,
          agentRoleTitle: agent.roleTitle,
          detectedLanguage: lang,
          anticipatorySuggestions: ctx.ordersList.slice(0, 3).map((o) => `Détails dossier #${o.orderNumber}`),
          recommendedPath: '/compte?tab=orders',
          needsHumanEscalation: false,
          actionWidget: {
            type: 'dossier_switcher',
            orders: ctx.ordersList.map((o) => ({
              orderNumber: o.orderNumber,
              vehicleLabel: o.vehicleLabel,
              currentStep: o.currentStep,
              stepLabel: o.stepLabel,
              totalEur: o.totalEur,
            })),
            plans: ctx.plansList.map((p) => ({
              planNumber: p.planNumber,
              vehicleLabel: p.vehicleLabel,
              totalEur: p.totalEur,
              paidEur: p.paidEur,
              remainingEur: p.remainingEur,
              frequency: p.frequency,
              nextDueDate: p.nextInstallment?.dueDate ?? null,
              nextAmountEur: p.nextInstallment?.amountEur ?? null,
              nextAmountEth: p.nextInstallment?.amountEth ?? null,
            })),
          },
        };
      }

      const reply =
        lang === 'en'
          ? `Dossier #${targetOrder.orderNumber} (${targetOrder.vehicleLabel}) is strictly tracked at Step ${targetOrder.currentStep}/15: "${targetOrder.stepLabel}". Total contract amount: €${targetOrder.totalEur.toLocaleString('en-US')}.`
          : `Votre dossier #${targetOrder.orderNumber} (${targetOrder.vehicleLabel}) est actuellement à l’Étape ${targetOrder.currentStep}/15 : « ${targetOrder.stepLabel} ». Montant contractuel : ${targetOrder.totalEur.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}.`;

      return {
        reply,
        agentName: agent.name,
        agentRoleTitle: agent.roleTitle,
        detectedLanguage: lang,
        anticipatorySuggestions:
          lang === 'en'
            ? ['View 15-step timeline', 'Check upcoming installment', 'Contact logistics team']
            : [
                'Voir les 15 étapes détaillées',
                'Consulter mon échéancier MY TESLA PLAN',
                'Contacter l’équipe logistique',
              ],
        recommendedPath: '/compte?tab=orders',
        needsHumanEscalation: false,
        actionWidget: {
          type: 'order_track',
          orderNumber: targetOrder.orderNumber,
          vehicleLabel: targetOrder.vehicleLabel,
          currentStep: targetOrder.currentStep,
          totalSteps: 15,
          stepLabel: targetOrder.stepLabel,
          status: targetOrder.status,
          targetUrl: '/compte?tab=orders',
        },
      };
    } else if (ctx.isAuthenticated) {
      return {
        reply:
          lang === 'en'
            ? 'Your verified account does not have an active vehicle order yet. I can simulate a custom MY TESLA PLAN or open the configurator for any Tesla model.'
            : 'Votre compte client est bien connecté et cloisonné, mais aucune commande n’est encore engagée. Souhaitez-vous que je simule un échéancier MY TESLA PLAN ou que nous configurions votre modèle ?',
        agentName: agent.name,
        agentRoleTitle: agent.roleTitle,
        detectedLanguage: lang,
        anticipatorySuggestions: [
          'Simuler MY TESLA PLAN sur Model Y',
          'Configurer une Tesla Model 3 Highland',
          'Comparer les modèles disponibles',
        ],
        recommendedPath: '/configurateur',
        needsHumanEscalation: false,
        actionWidget: {
          type: 'link',
          label: 'Ouvrir le configurateur Tesla',
          path: '/configurateur',
        },
      };
    } else {
      return {
        reply:
          lang === 'en'
            ? 'To inspect your personal 15-step order tracking safely without any risk of mixing client files, please sign in to your VoltAxis account.'
            : 'Pour protéger la confidentialité de chaque dossier, la consultation du suivi de commande en 15 étapes nécessite une connexion à votre espace personnel.',
        agentName: agent.name,
        agentRoleTitle: agent.roleTitle,
        detectedLanguage: lang,
        anticipatorySuggestions: [
          'Se connecter à mon compte (/connexion)',
          'Comment fonctionne le suivi en 15 étapes ?',
          'Découvrir les Tesla disponibles',
        ],
        recommendedPath: '/connexion',
        needsHumanEscalation: false,
        actionWidget: {
          type: 'link',
          label: 'Se connecter à mon espace client',
          path: '/connexion',
        },
      };
    }
  }

  // --------------------------------------------------------------------------
  // 4. FINANCIAL & MY TESLA PLAN (Simulator for Vehicles OR Exact Multi-Plan Tracking)
  // --------------------------------------------------------------------------
  const isSimulatorExplicit =
    /\b(simuler|simulation|calculer|calculette|combien par mois|acompte|mensualit[eé]s? sur|plan sur)\b/i.test(
      norm,
    );

  const isExplicitSpaceXTrimQuery = /\b(pack spacex|thrust|gaz froid|founder['’]?s series)\b/i.test(norm);

  // If user is asking about MY TESLA PLAN specifically for a vehicle (or from a vehicle card!)
  if (
    !isExplicitSpaceXTrimQuery &&
    (isSimulatorExplicit ||
      (focusedVehicle && /\b(plan|my tesla plan|payer|prix|financer|combien|mensualit|acompte|budget)\b/i.test(norm))) &&
    focusedVehicle &&
    focusedVehicle.variants[0]?.basePriceCents > 0
  ) {
    const baseEur = Math.round(focusedVehicle.variants[0].basePriceCents / 100);
    const deposit25 = Math.round(baseEur * 0.25);
    const monthly36 = Math.round((baseEur - deposit25) / 36);
    const monthlyEth = (monthly36 / ethRate).toFixed(4);

    let reply = `Analyse Financière pour votre ${focusedVehicle.modelName} (${baseEur.toLocaleString('fr-FR')} € TTC) :\n• Formule MY TESLA PLAN : 0 % d’intérêt bancaire (versements affectés uniquement).\n• Exemple équilibré (25 % d’acompte soit ${deposit25.toLocaleString('fr-FR')} €) : ${monthly36.toLocaleString('fr-FR')} € / mois (~${monthlyEth} ETH) sur 36 mois.\n\nAjustez ci-dessous l’acompte et la durée directement dans le simulateur interactif :`;
    if (ctx.isAuthenticated && ctx.plansList.length > 0) {
      reply += `\n\n(Note : ce calcul est indépendant de votre dossier actif #${ctx.plansList[0].planNumber}.)`;
    }

    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        `Configurer la ${focusedVehicle.modelName} avec options`,
        'Calculer les économies carburant vs thermique',
        'Comment payer par MetaMask en ETH ?',
      ],
      recommendedPath: `/acquisition?priceCents=${focusedVehicle.variants[0].basePriceCents}`,
      needsHumanEscalation: false,
      actionWidget: {
        type: 'plan_simulator',
        vehicleModel: focusedVehicle.modelName,
        vehicleSlug: focusedVehicle.slug,
        vehiclePriceEur: baseEur,
        ethEurRate: ethRate,
        defaultDepositPct: 25,
        defaultMonths: 36,
      },
    };
  }

  const isPaymentOrInstallment =
    Boolean(dossierMatch?.startsWith('PLAN-')) ||
    /\b(my tesla plan|tesla plan|plan d['’]acquisition|echeanc[ei]er?|[eé]ch[eé]anc[ei]er?|mensualit[eé]s?|acompte|combien je dois|prochaine [eé]ch[eé]ance|payer|versement|installment|next payment|due date|pago|cuota|rate|bezahlen|reste a payer|reste à payer|solde)\b/i.test(
      norm,
    );

  if (isPaymentOrInstallment) {
    // Authenticated client with 1 or more personal plans
    if (ctx.isAuthenticated && ctx.plansList.length > 0) {
      const targetPlan =
        (dossierMatch && ctx.plansList.find((p) => p.planNumber.toUpperCase() === dossierMatch)) ||
        ctx.plansList[0];

      // If multiple plans exist and user didn't specify which one, show the Switcher cleanly!
      if (ctx.plansList.length > 1 && !dossierMatch) {
        const lines = ctx.plansList
          .map((p) => {
            const nextStr = p.nextInstallment
              ? `prochaine échéance N°${p.nextInstallment.sequenceNumber} : ${p.nextInstallment.amountEur} € (~${p.nextInstallment.amountEth} ETH) le ${new Date(p.nextInstallment.dueDate).toLocaleDateString('fr-FR')}`
              : 'échéances à jour';
            return `• Dossier #${p.planNumber} (${p.vehicleLabel}) : reste ${p.remainingEur.toLocaleString('fr-FR')} € (${nextStr})`;
          })
          .join('\n');

        return {
          reply: `Gestionnaire Financier · Vous détenez ${ctx.plansList.length} dossiers MY TESLA PLAN actifs et strictement distincts :\n${lines}\n\nCliquez sur un dossier ci-dessous pour régler ou consulter son échéancier précis :`,
          agentName: agent.name,
          agentRoleTitle: agent.roleTitle,
          detectedLanguage: lang,
          anticipatorySuggestions: ctx.plansList.slice(0, 3).map((p) => `Consulter le dossier #${p.planNumber}`),
          recommendedPath: '/compte?tab=plans',
          needsHumanEscalation: false,
          actionWidget: {
            type: 'dossier_switcher',
            plans: ctx.plansList.map((p) => ({
              planNumber: p.planNumber,
              vehicleLabel: p.vehicleLabel,
              totalEur: p.totalEur,
              paidEur: p.paidEur,
              remainingEur: p.remainingEur,
              frequency: p.frequency,
              nextDueDate: p.nextInstallment?.dueDate ?? null,
              nextAmountEur: p.nextInstallment?.amountEur ?? null,
              nextAmountEth: p.nextInstallment?.amountEth ?? null,
            })),
            orders: ctx.ordersList.map((o) => ({
              orderNumber: o.orderNumber,
              vehicleLabel: o.vehicleLabel,
              currentStep: o.currentStep,
              stepLabel: o.stepLabel,
              totalEur: o.totalEur,
            })),
          },
        };
      }

      if (targetPlan.nextInstallment) {
        const inst = targetPlan.nextInstallment;
        const reply =
          lang === 'en'
            ? `Financial File #${targetPlan.planNumber} (${targetPlan.vehicleLabel}): Next installment (#${inst.sequenceNumber}) of €${inst.amountEur.toLocaleString('en-US')} (~${inst.amountEth} ETH) is scheduled for ${new Date(inst.dueDate).toLocaleDateString('en-US')}. Remaining balance: €${targetPlan.remainingEur.toLocaleString('en-US')}.`
            : `Dossier Financier #${targetPlan.planNumber} (${targetPlan.vehicleLabel}) :\n• Prochaine échéance : N°${inst.sequenceNumber} d’un montant de ${inst.amountEur.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} (~${inst.amountEth} ETH), prévue le ${new Date(inst.dueDate).toLocaleDateString('fr-FR')} (délai de grâce 7 jours inclus).\n• Solde restant sur ce contrat : ${targetPlan.remainingEur.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} sur ${targetPlan.totalEur.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}.`;

        return {
          reply,
          agentName: agent.name,
          agentRoleTitle: agent.roleTitle,
          detectedLanguage: lang,
          anticipatorySuggestions:
            lang === 'en'
              ? ['Pay now via MetaMask', 'View complete payment schedule', 'Explain 7-day grace period']
              : [
                  'Régler maintenant par MetaMask',
                  'Voir tout l’échéancier de ce dossier',
                  'Suivre la livraison de ce véhicule',
                ],
          recommendedPath: '/compte?tab=plans',
          needsHumanEscalation: false,
          actionWidget: {
            type: 'installment_pay',
            planNumber: targetPlan.planNumber,
            installmentNumber: inst.sequenceNumber,
            amountEur: inst.amountEur,
            amountEth: inst.amountEth,
            dueDate: inst.dueDate,
            targetUrl: '/compte?tab=plans',
          },
        };
      }

      return {
        reply: `Votre dossier MY TESLA PLAN #${targetPlan.planNumber} (${targetPlan.vehicleLabel}) affiche un solde restant de ${targetPlan.remainingEur.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} sur ${targetPlan.totalEur.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}. Toutes vos échéances exigibles sont à jour !`,
        agentName: agent.name,
        agentRoleTitle: agent.roleTitle,
        detectedLanguage: lang,
        anticipatorySuggestions: [
          'Voir l’historique de mes paiements',
          'Suivre la livraison en 15 étapes',
          'Simuler un second véhicule',
        ],
        recommendedPath: '/compte?tab=plans',
        needsHumanEscalation: false,
        actionWidget: {
          type: 'link',
          label: `Consulter le dossier #${targetPlan.planNumber}`,
          path: '/compte?tab=plans',
        },
      };
    }

    // Guest or Client without plan -> Explain MY TESLA PLAN + Interactive Simulator!
    let reply =
      'MY TESLA PLAN est notre formule d’acquisition progressive par versements affectés. Ce n’est PAS un crédit bancaire : aucun intérêt usuraire ni dossier bancaire lourd. Vous réglez un 1er acompte personnalisable, puis des versements réguliers en crypto via MetaMask (Ethereum Mainnet / Sepolia) avec un délai de grâce contractuel de 7 jours.';
    let suggestions = [
      'Simuler mon plan d’acquisition',
      'Comment fonctionne le paiement MetaMask ?',
      'Comparer les Tesla en stock',
    ];
    if (lang === 'en') {
      reply =
        'MY TESLA PLAN is our progressive acquisition system via allocated installments. It is NOT a bank loan: no credit interest and no bank delays. You pay a customizable initial deposit followed by regular crypto installments via MetaMask with a 7-day grace period.';
      suggestions = ['Simulate MY TESLA PLAN', 'How does MetaMask payment work?', 'View available models'];
    } else if (lang === 'es') {
      reply =
        'MY TESLA PLAN es nuestra fórmula de adquisición progresiva mediante cuotas asignadas. NO es un crédito bancario: sin intereses usurarios ni trámites bancarios complejos. Usted abona un anticipo personalizable y luego cuotas regulares en cripto mediante MetaMask con un período de gracia contractual de 7 días.';
      suggestions = ['Simular plan MY TESLA PLAN', '¿Cómo pagar con MetaMask?', 'Ver modelos disponibles'];
    } else if (lang === 'de') {
      reply =
        'MY TESLA PLAN ist unser progressives Erwerbsmodell durch zweckgebundene Raten. Es ist KEIN Bankkredit: keine Zinsen und keine bürokratischen Bankprüfungen. Sie leisten eine anpassbare Anzahlung und anschließende Ratenzahlungen in Krypto über MetaMask mit einer 7-tägigen Kulanzfrist.';
      suggestions = ['MY TESLA PLAN berechnen', 'Zahlung per MetaMask erklären', 'Tesla-Modelle ansehen'];
    }

    const simVehicle = focusedVehicle && focusedVehicle.variants[0]?.basePriceCents > 0 ? focusedVehicle : VEHICLE_CATALOG[0];
    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: suggestions,
      recommendedPath: '/acquisition',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'plan_simulator',
        vehicleModel: simVehicle.modelName,
        vehicleSlug: simVehicle.slug,
        vehiclePriceEur: Math.round((simVehicle.variants[0]?.basePriceCents ?? 3999000) / 100),
        ethEurRate: ethRate,
        defaultDepositPct: 25,
        defaultMonths: 36,
      },
    };
  }

  // Domain routing intent flags (evaluated cleanly before generic fallbacks)
  const isEnergyDomain =
    /\b(powerwall|megapack|batterie domestique|stockage d['’]?[eé]nergie|onduleur hybride|mppt|autobidder|vpp|centrale virtuelle|secours [eé]lectrique|panneaux? solaires?)\b/i.test(
      norm,
    );
  const isHomeChargingDomain =
    /\b(wall connector|universal wall|powershare|nacs|sae j3400|j1772|connecteur mobile|c[aâ]ble type 2|mennekes|p17|nema 14-50|nema 5-15|recharge [aà] domicile|borne murale|borne de recharge|puissance de charge|temps de charge)\b/i.test(
      norm,
    );
  const isSuperchargerDomain =
    /\b(superchargeu?r|supercharger|marque blanche|white.?label|for business|ccs2|fair use|usage [eé]quitable|stalle|325\s*kw|500\s*kw|tarif kwh|tarif supercharg|corridor)\b/i.test(
      norm,
    );
  const isNewsDomain =
    /\b(actualit[eé]s?|blog|news|robotaxi|cybercab|80\s*000|million de powerwall|lathrop|cortex|nouveaut[eé]s?\s*2026)\b/i.test(
      norm,
    ) && !/\b(bours[ei]|action|actions|nasdaq|spcx|tsla|valorisation)\b/i.test(norm);
  const isLegalLangDomain =
    /\b(mentions? l[eé]gales?|confidentialit[eé]|vie priv[eé]e|rgpd|gdpr|ccpa|cpra|cnil|cookies?|donn[eé]es personnelles|langues?|continents?|traduction|traduire|multilingue|paiement sur ce site|paiement disponible)\b/i.test(
      norm,
    );
  const isRoadsterPackSpaceX =
    /\b(roadster|pack spacex|propulseurs?\s*[aà]\s*gaz|gaz froid|founder['’]?s series)\b/i.test(norm);
  const isGreetingCheck = /\b(bonjour|salut|coucou|hello|hi|guten tag|hallo|hola|buenas|ol[aá]|ciao|habari|sannu|kia ora|bula|talofa|aide|help)\b/i.test(norm);
  const isExplicitNonMarket =
    isEnergyDomain ||
    isHomeChargingDomain ||
    isSuperchargerDomain ||
    isNewsDomain ||
    isLegalLangDomain ||
    isRoadsterPackSpaceX;

  // --------------------------------------------------------------------------
  // 5. TSLA & SpaceX Deep Mastery: Valuation, Share Conversion & Exchange Mechanics
  // --------------------------------------------------------------------------
  const isMarket =
    !(isRoadsterPackSpaceX && !/\b(action|actions|bourse|nasdaq|spcx|valorisation|chiffre)\b/i.test(norm)) &&
    /\b(tsla|spacex|starlink|starship|xai|elon|musk|action|actions|bourse|cours|nasdaq|investir|spcx|march[eé]|fluctuation|valorisation|capitalisation|bilan|chiffre d['’]affaires|revenu|marge|fcf|cash flow|dette|sec|edgar|10-k|10-q|s-1|ipo|lock-up|ordre|limit[eé]|cto|pea|courtier|broker|w-8ben|pfu|horaire|pr[eé]-march[eé]|spread|liquidit[eé]|carnet|transaction boursi|stock|shares|valuation|trading|order)\b/i.test(
      norm,
    );

  if (isMarket || (assistantMode === 'financial' && !isExplicitNonMarket && !focusedVehicle && !isGreetingCheck && norm.length >= 10)) {
    const { assets } = await getEnrichedMarketAssets();
    const tsla = assets.find((a) => a.symbol === 'TSLA');
    const spcx = assets.find((a) => a.symbol === 'SPCX');

    const tslaPrice = tsla?.priceUsd ?? 358.36;
    const tslaPrevClose = tsla?.previousCloseUsd ?? 352.4;
    const tslaPct = tsla?.changePct ?? 1.69;
    const tslaCap = tsla?.marketCapBillionsUsd ?? 1150.4;
    const tslaVol = tsla?.volume ?? 69840200;

    const spcxPrice = spcx?.priceUsd ?? 137.98;
    const spcxPrevClose = spcx?.previousCloseUsd ?? 135.14;
    const spcxPct = spcx?.changePct ?? 2.1;
    const spcxCap = spcx?.marketCapBillionsUsd ?? 1809.2;
    const spcxVol = spcx?.volume ?? 42180500;

    const EUR_TO_USD = 1.08;

    const calcSeriesPct = (asset: typeof tsla, period: '1M' | '1Y' | '5Y'): string => {
      const pts = asset?.series?.[period] ?? [];
      if (pts.length < 2 || pts[0].priceUsd <= 0) return 'N/D';
      const pct = ((asset!.priceUsd - pts[0].priceUsd) / pts[0].priceUsd) * 100;
      return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
    };

    const mentionsTsla = /\b(tsla|tesla|megapack|robotaxi|fsd)\b/i.test(norm);
    const mentionsSpcx = /\b(spacex|spcx|starlink|starship|xai|falcon|ipo|lock-up|s-1)\b/i.test(norm);

    // 5A. Share / EUR / USD Live Converter & Position Calculator
    const shareCountMatch = rawMessage.match(/(\d+(?:[.,\s]\d+)?)\s*(?:actions?|shares?|titres?)\b/i);
    const moneyAmountMatch = rawMessage.match(/(\d+(?:[\s\u00a0.]\d{3})*(?:[.,]\d+)?)\s*(?:€|eur|euros?|\$|usd|dollars?)\b/i);
    const isConversionIntent =
      Boolean(shareCountMatch) ||
      Boolean(moneyAmountMatch) ||
      /\b(combien d['’]?actions|convertir|calculer.*actions|avec \d+|pour \d+)\b/i.test(norm);

    if (isConversionIntent) {
      const targetSym: 'TSLA' | 'SPCX' = mentionsSpcx && !mentionsTsla ? 'SPCX' : 'TSLA';
      const targetPrice = targetSym === 'SPCX' ? spcxPrice : tslaPrice;

      if (shareCountMatch && !moneyAmountMatch) {
        const qty = Math.max(1, Number(shareCountMatch[1].replace(/\s+/g, '').replace(',', '.')) || 1);
        const totalUsd = qty * targetPrice;
        const totalEur = totalUsd / EUR_TO_USD;
        const tslaTotalEur = (qty * tslaPrice) / EUR_TO_USD;
        const spcxTotalEur = (qty * spcxPrice) / EUR_TO_USD;

        const reply =
          lang === 'en'
            ? `Live NASDAQ Share Cost Calculation (${qty} shares):\n• ${qty} × Tesla (TSLA @ $${tslaPrice.toFixed(2)}): $${(qty * tslaPrice).toLocaleString('en-US', { maximumFractionDigits: 2 })} (~${Math.round(tslaTotalEur).toLocaleString('en-US')} €)\n• ${qty} × SpaceX (SPCX @ $${spcxPrice.toFixed(2)}): $${(qty * spcxPrice).toLocaleString('en-US', { maximumFractionDigits: 2 })} (~${Math.round(spcxTotalEur).toLocaleString('en-US')} €)\n• Execution note: NASDAQ orders settle in USD through a regulated broker (standard brokerage/FX spread applies; VoltAxis executes zero trades on-site).`
            : `Chiffrage boursier en direct pour ${qty} action(s) (base ~${EUR_TO_USD} USD/EUR) :\n• ${qty} × Tesla (NASDAQ: TSLA à $${tslaPrice.toFixed(2)}) : $${(qty * tslaPrice).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} soit ~${Math.round(tslaTotalEur).toLocaleString('fr-FR')} €\n• ${qty} × SpaceX (NASDAQ: SPCX à $${spcxPrice.toFixed(2)}) : $${(qty * spcxPrice).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} soit ~${Math.round(spcxTotalEur).toLocaleString('fr-FR')} €\n• Note d’exécution : Sur un Compte-Titres Ordinaire (CTO), vous pouvez acheter des actions entières ou des fractions dès quelques dizaines d’euros via un ordre à cours limité.`;

        return {
          reply,
          agentName: agent.name,
          agentRoleTitle: agent.roleTitle,
          detectedLanguage: lang,
          anticipatorySuggestions: [
            'Comment passer un ordre limité sur le NASDAQ ?',
            'Comparer la valorisation TSLA vs SpaceX',
            'Contacter un conseiller sur WhatsApp',
          ],
          recommendedPath: '/investissement',
          needsHumanEscalation: false,
          actionWidget: {
            type: 'share_converter',
            defaultAmountEur: Math.max(250, Math.round(totalEur)),
            defaultSymbol: targetSym,
            tslaPriceUsd: tslaPrice,
            spcxPriceUsd: spcxPrice,
            eurToUsdRate: EUR_TO_USD,
            whatsappNumber: settings.whatsappNumber,
            whatsappPrefill: settings.whatsappPrefill,
            targetUrl: '/investissement',
          },
        };
      }

      const rawNum = moneyAmountMatch ? moneyAmountMatch[1].replace(/[\s\u00a0]/g, '').replace(',', '.') : '2500';
      const parsedAmount = Math.max(50, Number(rawNum) || 2500);
      const isUsdInput = Boolean(moneyAmountMatch && /(\$|usd|dollar)/i.test(moneyAmountMatch[0]));
      const amountEur = isUsdInput ? Math.round(parsedAmount / EUR_TO_USD) : Math.round(parsedAmount);
      const amountUsd = isUsdInput ? parsedAmount : parsedAmount * EUR_TO_USD;

      const eqTsla = amountUsd / tslaPrice;
      const eqSpcx = amountUsd / spcxPrice;

      const reply =
        lang === 'en'
          ? `Live Position Conversion for ${amountEur.toLocaleString('en-US')} € (~$${amountUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })} USD):\n• Tesla (TSLA @ $${tslaPrice.toFixed(2)}): ≈ ${eqTsla.toFixed(2)} shares (${tslaPct >= 0 ? '+' : ''}${tslaPct.toFixed(2)}% today)\n• SpaceX (SPCX @ $${spcxPrice.toFixed(2)}): ≈ ${eqSpcx.toFixed(2)} shares (${spcxPct >= 0 ? '+' : ''}${spcxPct.toFixed(2)}% today)\n• 50/50 Split: ≈ ${(eqTsla / 2).toFixed(2)} TSLA + ${(eqSpcx / 2).toFixed(2)} SPCX.\n• Strategic tip: Use fractional shares on a regulated broker with a Limit Order during NASDAQ market hours (15:30–22:00 CET).`
          : `Conversion boursière en direct pour ${amountEur.toLocaleString('fr-FR')} € (soit ~$${amountUsd.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} USD à ${EUR_TO_USD}) :\n• 100 % Tesla (TSLA à $${tslaPrice.toFixed(2)}) : ≈ ${eqTsla.toFixed(2)} actions (${tslaPct >= 0 ? '+' : ''}${tslaPct.toFixed(2)} % séance)\n• 100 % SpaceX (SPCX à $${spcxPrice.toFixed(2)}) : ≈ ${eqSpcx.toFixed(2)} actions (${spcxPct >= 0 ? '+' : ''}${spcxPct.toFixed(2)} % séance)\n• Mix 50/50 : ≈ ${(eqTsla / 2).toFixed(2)} TSLA + ${(eqSpcx / 2).toFixed(2)} SPCX.\n• Conseil d’exécution : Privilégiez un Compte-Titres Ordinaire (CTO) gérant les fractions d’actions et un ordre à cours limité pendant les heures d’ouverture du NASDAQ (15h30–22h00 CET).`;

      return {
        reply,
        agentName: agent.name,
        agentRoleTitle: agent.roleTitle,
        detectedLanguage: lang,
        anticipatorySuggestions: [
          'Quelle différence entre ordre limité et au marché ?',
          'Valorisation et bilan détaillé de SpaceX (SPCX)',
          'Valorisation et bilan détaillé de Tesla (TSLA)',
        ],
        recommendedPath: '/investissement',
        needsHumanEscalation: false,
        actionWidget: {
          type: 'share_converter',
          defaultAmountEur: amountEur,
          defaultSymbol: targetSym,
          tslaPriceUsd: tslaPrice,
          spcxPriceUsd: spcxPrice,
          eurToUsdRate: EUR_TO_USD,
          whatsappNumber: settings.whatsappNumber,
          whatsappPrefill: settings.whatsappPrefill,
          targetUrl: '/investissement',
        },
      };
    }

    // 5B. Exchange Mechanics, Order Types, Hours, CTO vs PEA & Tax Rules
    const isTradingMechanics =
      /\b(ordre|limit[eé]|au march[eé]|market order|stop|horaire|ouverture|cl[oô]ture|pr[eé]-march[eé]|cto|pea|compte-titres|fraction|w-8ben|pfu|fiscal|courtier|broker|spread|liquidit[eé]|carnet|transaction boursi|passer un ordre|comment investir|comment acheter.*action)\b/i.test(
        norm,
      );

    if (isTradingMechanics) {
      const reply =
        lang === 'en'
          ? `NASDAQ Trading Mechanics & Execution Guide (TSLA & SPCX):\n1. Account Type: Both TSLA ($${tslaPrice.toFixed(2)}) and SPCX ($${spcxPrice.toFixed(2)}) are US NASDAQ-listed equities — use a standard brokerage account (CTO in France, NOT eligible for PEA) supporting fractional shares and W-8BEN tax treaty filing.\n2. NASDAQ Hours (Paris CET): Regular session 15:30–22:00 CET (tightest spreads & highest liquidity). Pre-market (10:00–15:30) and After-Hours (22:00–02:00) have thinner books and wider volatility.\n3. Order Strategy: Prefer a Limit Order (caps your maximum buy price) over a Market Order during the first 15 minutes of market open; use Stop-Limit orders to manage downside.\n4. VoltAxis Compliance: Zero brokerage orders are executed on our platform — click below to get personalized broker orientation on WhatsApp.`
          : `Maîtrise des Transactions & Mécaniques Boursières (NASDAQ : TSLA & SPCX) :\n1. Enveloppe & Fiscalité (France / UE) : TSLA ($${tslaPrice.toFixed(2)}) et SPCX ($${spcxPrice.toFixed(2)}) étant cotés au NASDAQ (USA), ils ne sont PAS éligibles au PEA. Passez par un Compte-Titres Ordinaire (CTO) avec fractions d’actions, conversion EUR/USD transparente, formulaire W-8BEN et PFU (30 %) sur plus-values.\n2. Horaires NASDAQ (heure de Paris CET) : Séance régulière 15h30 – 22h00 CET (liquidité maximale, spread serré). Évitez les ordres au marché en pré-marché (10h00–15h30) ou hors séance (22h00–02h00).\n3. Stratégie d’ordres :\n• Ordre à cours limité (Limit) : Fixe votre prix plafond d’achat — indispensable à l’ouverture américaine.\n• Ordre au marché (Market) : Exécution immédiate au meilleur prix du carnet, risqué en forte volatilité.\n• Ordre Stop : Déclenche une protection automatique sous un seuil défini.\n4. Cloisonnement strict : Aucun passage d’ordre financier n’a lieu sur VoltAxis. Échangez sur WhatsApp pour être orienté vers les courtiers adaptés à votre profil.`;

      return {
        reply,
        agentName: agent.name,
        agentRoleTitle: agent.roleTitle,
        detectedLanguage: lang,
        anticipatorySuggestions: [
          'Convertir 2 500 € en actions TSLA & SPCX',
          'Voir la valorisation détaillée de SpaceX (SPCX)',
          'Comparer Tesla (TSLA) vs SpaceX (SPCX)',
        ],
        recommendedPath: '/investissement',
        needsHumanEscalation: false,
        actionWidget: {
          type: 'whatsapp_advisor',
          phoneNumber: settings.whatsappNumber,
          label: 'Être orienté sur WhatsApp vers un courtier adapté',
          prefilledMessage: settings.whatsappPrefill,
        },
      };
    }

    // 5C. Detailed Valuation, Financials, IPO Trajectory & SEC EDGAR Filings
    const isValuationQuery =
      /\b(valorisation|capitalisation|bilan|chiffre d['’]affaires|revenu|marge|fcf|free cash|dette|fondament|sec|edgar|10-k|10-q|s-1|ipo|lock-up|rondes|starship|megapack|livraisons)\b/i.test(
        norm,
      );
    const hasBothAndFluctuation = mentionsTsla && mentionsSpcx && /\b(fluctuation|compar|vs|versus|diff[eé]rence)\b/i.test(norm);

    if (isValuationQuery && !hasBothAndFluctuation) {
      const targetAsset = mentionsSpcx && !mentionsTsla ? spcx : tsla;
      if (targetAsset) {
        const isSpaceX = targetAsset.symbol === 'SPCX';
        const fin = targetAsset.financials;
        const milestonesText = (targetAsset.valuationMilestones ?? [])
          .map((m) => `• ${m.dateLabel} — ${m.stage} : ${m.valuationBillionsUsd.toLocaleString('fr-FR')} Md$ (${m.note})`)
          .join('\n');

        const reply = isSpaceX
          ? `Valorisation & Fondamentaux Détaillés — ${targetAsset.companyName} (NASDAQ : SPCX) :\n• Cotation actuelle : $${targetAsset.priceUsd.toFixed(2)} (${targetAsset.changePct >= 0 ? '+' : ''}${targetAsset.changePct.toFixed(2)} %) · Capitalisation : ${targetAsset.marketCapBillionsUsd.toLocaleString('fr-FR')} Md$\n• Compte de résultat (${fin.period}) : CA ${fin.revenueBillionsUsd} Md$ · Résultat opérationnel ${fin.operatingIncomeBillionsUsd} Md$ · Marge op. ${fin.operatingMarginPct} % · Free Cash Flow ${fin.freeCashFlowBillionsUsd} Md$ · Dette ${fin.totalDebtBillionsUsd} Md$\n• Référence clé : ${fin.operationalKpiLabel} → ${fin.operationalKpiValue}\n• Trajectoire de valorisation :\n${milestonesText}\n• Catalyseurs : Starlink (rentabilité télécoms mondiale), cadence Falcon 9 / Starship et synergie d’infrastructure IA (xAI).`
          : `Valorisation & Fondamentaux Détaillés — ${targetAsset.companyName} (NASDAQ : TSLA) :\n• Cotation actuelle : $${targetAsset.priceUsd.toFixed(2)} (${targetAsset.changePct >= 0 ? '+' : ''}${targetAsset.changePct.toFixed(2)} %) · Capitalisation : ${targetAsset.marketCapBillionsUsd.toLocaleString('fr-FR')} Md$\n• Compte de résultat (${fin.period}) : CA ${fin.revenueBillionsUsd} Md$ · Résultat opérationnel ${fin.operatingIncomeBillionsUsd} Md$ · Résultat net ${fin.netIncomeBillionsUsd} Md$ · Marge op. ${fin.operatingMarginPct} % · Free Cash Flow ${fin.freeCashFlowBillionsUsd} Md$ · Dette ${fin.totalDebtBillionsUsd} Md$\n• KPI industriel : ${fin.operationalKpiLabel} → ${fin.operationalKpiValue}\n• Jalons de capitalisation :\n${milestonesText}\n• Catalyseurs : Croissance record de Tesla Energy (Megapack), déploiement FSD/Robotaxi et levier de marge logicielle.`;

        return {
          reply,
          agentName: agent.name,
          agentRoleTitle: agent.roleTitle,
          detectedLanguage: lang,
          anticipatorySuggestions: [
            isSpaceX ? 'Valorisation détaillée de Tesla (TSLA)' : 'Valorisation détaillée de SpaceX (SPCX)',
            'Combien d’actions avec 5 000 € ?',
            'Comment passer un ordre limité sur le NASDAQ ?',
          ],
          recommendedPath: '/investissement',
          needsHumanEscalation: false,
          actionWidget: {
            type: 'valuation_deep_dive',
            symbol: targetAsset.symbol,
            companyName: targetAsset.companyName,
            priceUsd: targetAsset.priceUsd,
            changePct: targetAsset.changePct,
            marketCapBillionsUsd: targetAsset.marketCapBillionsUsd,
            revenueBillionsUsd: fin.revenueBillionsUsd,
            operatingIncomeBillionsUsd: fin.operatingIncomeBillionsUsd,
            operatingMarginPct: fin.operatingMarginPct,
            freeCashFlowBillionsUsd: fin.freeCashFlowBillionsUsd,
            totalDebtBillionsUsd: fin.totalDebtBillionsUsd,
            operationalKpiLabel: fin.operationalKpiLabel,
            operationalKpiValue: fin.operationalKpiValue,
            milestones: targetAsset.valuationMilestones ?? [],
            secFilings: targetAsset.secFilings ?? [],
            targetUrl: '/investissement',
          },
        };
      }
    }

    // 5D. Head-to-Head Comparison or Live Session Fluctuation Intelligence (TSLA & SpaceX)
    const tsla1M = calcSeriesPct(tsla, '1M');
    const tsla1Y = calcSeriesPct(tsla, '1Y');
    const spcx1M = calcSeriesPct(spcx, '1M');
    const spcx1Y = calcSeriesPct(spcx, '1Y');

    let reply = '';
    if (mentionsSpcx && !mentionsTsla) {
      reply = `Salle de Marché SpaceX (NASDAQ : SPCX) :\n• Cours en séance : $${spcxPrice.toFixed(2)} (${spcxPct >= 0 ? '+' : ''}${spcxPct.toFixed(2)} % vs clôture $${spcxPrevClose.toFixed(2)}) · Fourchette jour $${(spcx?.dayLowUsd ?? 130.78).toFixed(2)} – $${(spcx?.dayHighUsd ?? 139.34).toFixed(2)} · Volume ${spcxVol.toLocaleString('fr-FR')}\n• Capitalisation : ${spcxCap.toLocaleString('fr-FR')} Md$ (IPO 12 juin 2026 à 135 $, post-expiration lock-up) · Tendances : 1M ${spcx1M} | 1A ${spcx1Y}\n• Fondamentaux : CA ${spcx?.financials.revenueBillionsUsd ?? 22.4} Md$ · Marge op. ${spcx?.financials.operatingMarginPct ?? 18.3} % · Starlink (>4,5M+ abonnés) + Starship + xAI.\n• Rappel : Aucun passage d’ordre financier sur VoltAxis — utilisez le simulateur ou WhatsApp pour être orienté vers un courtier CTO régulé.`;
    } else if (mentionsTsla && !mentionsSpcx) {
      reply = `Salle de Marché Tesla (NASDAQ : TSLA) :\n• Cours en séance : $${tslaPrice.toFixed(2)} (${tslaPct >= 0 ? '+' : ''}${tslaPct.toFixed(2)} % vs clôture $${tslaPrevClose.toFixed(2)}) · Fourchette jour $${(tsla?.dayLowUsd ?? 351.94).toFixed(2)} – $${(tsla?.dayHighUsd ?? 367.2).toFixed(2)} · Volume ${tslaVol.toLocaleString('fr-FR')}\n• Capitalisation : ${tslaCap.toLocaleString('fr-FR')} Md$ · Tendances : 1M ${tsla1M} | 1A ${tsla1Y}\n• Fondamentaux : CA ${tsla?.financials.revenueBillionsUsd ?? 97.69} Md$ · Marge op. ${tsla?.financials.operatingMarginPct ?? 7.2} % · FCF ${tsla?.financials.freeCashFlowBillionsUsd ?? 3.58} Md$ · 1 789 226 livraisons/an + Megapack + FSD/Robotaxi.\n• Rappel : Aucun ordre financier n’est exécuté sur le site. Vous pouvez convertir un montant en actions ci-dessous ou contacter un conseiller sur WhatsApp.`;
    } else if (lang === 'en') {
      reply = `Live Market Room (NASDAQ: TSLA & SpaceX SPCX):\n• Tesla (TSLA): $${tslaPrice.toFixed(2)} (${tslaPct >= 0 ? '+' : ''}${tslaPct.toFixed(2)}%) · Cap $${tslaCap.toLocaleString('en-US')}B · 1M ${tsla1M} / 1Y ${tsla1Y} · Rev $${tsla?.financials.revenueBillionsUsd ?? 97.69}B (Op. Margin ${tsla?.financials.operatingMarginPct ?? 7.2}%) driven by Megapack Energy & Robotaxi/FSD.\n• SpaceX (SPCX): $${spcxPrice.toFixed(2)} (${spcxPct >= 0 ? '+' : ''}${spcxPct.toFixed(2)}%) · Cap $${spcxCap.toLocaleString('en-US')}B · 1M ${spcx1M} / 1Y ${spcx1Y} · Rev $${spcx?.financials.revenueBillionsUsd ?? 22.4}B (Op. Margin ${spcx?.financials.operatingMarginPct ?? 18.3}%) powered by Starlink, Starship & xAI.\n• Execution rule: VoltAxis runs zero on-site brokerage trades — connect via WhatsApp for certified CTO/broker guidance.`;
    } else {
      reply = `Observatoire Marchés & Valorisation Comparée (NASDAQ : TSLA & SpaceX SPCX) :\n• Tesla (TSLA) : $${tslaPrice.toFixed(2)} (${tslaPct >= 0 ? '+' : ''}${tslaPct.toFixed(2)} %) · Cap. ${tslaCap.toLocaleString('fr-FR')} Md$ · Tendances 1M ${tsla1M} / 1A ${tsla1Y} · CA ${tsla?.financials.revenueBillionsUsd ?? 97.69} Md$ (marge ${tsla?.financials.operatingMarginPct ?? 7.2} %) porté par Megapack Énergie, FSD/Robotaxi et les livraisons mondiales.\n• SpaceX (SPCX) : $${spcxPrice.toFixed(2)} (${spcxPct >= 0 ? '+' : ''}${spcxPct.toFixed(2)} %) · Cap. ${spcxCap.toLocaleString('fr-FR')} Md$ · Tendances 1M ${spcx1M} / 1A ${spcx1Y} · CA ${spcx?.financials.revenueBillionsUsd ?? 22.4} Md$ (marge ${spcx?.financials.operatingMarginPct ?? 18.3} %) porté par Starlink, Starship et l’infrastructure IA xAI.\n• Cloisonnement & exécution : Aucun passage d’ordre boursier sur le site ; ces cotations sont totalement séparées de votre dossier véhicule MY TESLA PLAN.`;
    }

    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions:
        lang === 'en'
          ? [
              'How many TSLA or SPCX shares for 2,500 EUR?',
              'NASDAQ Limit Order & CTO rules explained',
              'SpaceX deep valuation & SEC filings',
            ]
          : [
              'Combien d’actions TSLA ou SPCX pour 2 500 € ?',
              'Comment passer un ordre limité sur le NASDAQ (CTO vs PEA) ?',
              'Valorisation détaillée SpaceX & dépôts SEC EDGAR',
            ],
      recommendedPath: '/investissement',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'market_flash',
        tslaPriceUsd: tslaPrice,
        tslaChangePct: tslaPct,
        tslaMarketCapB: tslaCap,
        spacexValuationB: spcxCap,
        tslaCatalysts: 'Megapack Energy · FSD / Robotaxi · Livraisons mondiales',
        spacexCatalysts: 'Starlink Global · Starship · Synergie IA (xAI)',
        whatsappNumber: settings.whatsappNumber,
        targetUrl: '/investissement',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 6. MetaMask & Paiement Direct sur le Site (sans jargon technique)
  // --------------------------------------------------------------------------
  const isCryptoCheckout =
    /\b(metamask|crypto|ethereum|eth|sepolia|wallet|portefeuille|payer en crypto|pagar con metamask)\b/i.test(
      norm,
    );

  if (isCryptoCheckout) {
    let reply = `Paiement disponible sur ce site : VoltAxis gère l’ensemble des règlements d’acompte, commandes d’accessoires, bornes de recharge, énergie et mensualités MY TESLA PLAN directement par MetaMask sur ${settings.cryptoNetworkName}. Le cours de référence est de ${settings.cryptoEthEurRate.toLocaleString('fr-FR')} EUR/ETH, avec confirmation immédiate et quittance horodatée dans votre espace client.`;
    let suggestions = [
      'Accéder au terminal de paiement (/commande)',
      'Connecter mon portefeuille MetaMask',
      'Simuler un échéancier en ETH',
    ];
    if (lang === 'es') {
      reply = `Pago disponible en este sitio: VoltAxis procesa todos los anticipos, accesorios, cargadores y cuotas MY TESLA PLAN directamente mediante MetaMask en ${settings.cryptoNetworkName}. Tasa de referencia: ${settings.cryptoEthEurRate} EUR/ETH, con confirmación inmediata y recibo en su cuenta.`;
      suggestions = ['Ir al terminal de pago (/commande)', 'Conectar MetaMask', 'Simular cuotas en ETH'];
    } else if (lang === 'pt') {
      reply = `Pagamento disponível neste site: a VoltAxis processa pagamentos e parcelas MY TESLA PLAN diretamente via MetaMask em ${settings.cryptoNetworkName} (referência ${settings.cryptoEthEurRate} EUR/ETH) com recibo automático.`;
      suggestions = ['Ir para pagamento (/commande)', 'Simular MY TESLA PLAN'];
    } else if (lang === 'de') {
      reply = `Zahlung auf dieser Website verfügbar: VoltAxis wickelt Anzahlungen, Ladehardware, Energie und Raten direkt über MetaMask auf ${settings.cryptoNetworkName} ab (Referenzkurs ${settings.cryptoEthEurRate} EUR/ETH) mit sofortiger Quittung.`;
      suggestions = ['Zum Zahlungsbereich (/commande)', 'MetaMask verbinden', 'Ratenplan berechnen'];
    } else if (lang === 'it') {
      reply = `Pagamento disponibile su questo sito: VoltAxis gestisce acconti, ricarica, energia e rate MY TESLA PLAN direttamente con MetaMask su ${settings.cryptoNetworkName} (${settings.cryptoEthEurRate} EUR/ETH).`;
      suggestions = ['Vai al pagamento (/commande)', 'Simula MY TESLA PLAN'];
    } else if (lang !== 'fr') {
      reply = `${getNativeGreetingPrefix(lang)}Payment available on this site: VoltAxis processes deposits, accessories, charging hardware, energy systems, and MY TESLA PLAN installments directly via MetaMask on ${settings.cryptoNetworkName}. Reference rate: €${settings.cryptoEthEurRate.toLocaleString('en-US')} per ETH, with instant verified receipt generation in your client account.`;
      suggestions = ['Go to payment terminal (/commande)', 'Connect my MetaMask wallet', 'Simulate MY TESLA PLAN'];
    }
    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: suggestions,
      recommendedPath: '/commande',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'link',
        label:
          lang === 'es'
            ? 'Acceder al pago con MetaMask'
            : lang === 'de'
              ? 'Zur MetaMask-Zahlung'
              : lang !== 'fr'
                ? 'Go to MetaMask payment'
                : 'Accéder au paiement MetaMask',
        path: '/commande',
        description: 'Vérification transactionnelle directe et quittance horodatée',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 7A. Tesla Energy Storage Precision: Powerwall 3 & Megapack (US #1 & FR #2)
  // --------------------------------------------------------------------------
  if (isEnergyDomain) {
    const chgAgent = getAgentForVehicle('charging');
    const pw3 = ACCESSORIES_CATALOG.find((a) => a.id === 'acc-powerwall-3');
    const mega = ACCESSORIES_CATALOG.find((a) => a.id === 'acc-megapack');
    const pwPrice = Math.round((pw3?.priceCents ?? 749900) / 100);
    const megaPrice = Math.round((mega?.priceCents ?? 105000000) / 100);

    const mentionsMega = /\b(megapack|autobidder|utilitaire|centrale|5\s*mwh|3,9\s*mwh|2,5\s*mw|industriel)\b/i.test(norm);
    const mentionsPw = /\b(powerwall|domestique|maison|r[eé]sidentiel|onduleur|mppt|13,5\s*kwh)\b/i.test(norm);

    let reply = '';
    if (lang !== 'fr' && lang !== 'es' && lang !== 'de') {
      reply = `${getNativeGreetingPrefix(lang)}Tesla Energy Storage Precision (US #1 Priority · France #2):\n• **Tesla Powerwall 3 (${pw3?.sku ?? 'VA-ENG-PW3-13KWH'}) — €${pwPrice.toLocaleString('en-US')}**: 13.5 kWh LFP usable capacity (expandable to 94.5 kWh), 11.04 kW continuous / 22.08 kW peak output, integrated 3-MPPT hybrid solar inverter (up to 20 kW DC), 97.5% efficiency, IP67 weatherproofing, 10-year warranty (≥70% retained capacity). Supports US Virtual Power Plants (VPP / Storm Watch) & France solar self-consumption + outage backup.\n• **Tesla Megapack (${mega?.sku ?? 'VA-ENG-MEGA-5MWH'}) — €${megaPrice.toLocaleString('en-US')}**: 3.9 to 5 MWh per unit, up to 2.5 MW bidirectional inverter, cobalt-free LFP liquid-cooled architecture with Autobidder AI grid stabilization, 15-year warranty.`;
    } else if (mentionsMega && !mentionsPw) {
      reply = `Expertise Industrielle **Tesla Megapack** (${mega?.sku ?? 'VA-ENG-MEGA-5MWH'}) — États-Unis & France :\n• Capacité & Puissance : **3,9 à 5 MWh** par conteneur utilitaire · Puissance bidirectionnelle jusqu’à **2,5 MW**.\n• Architecture : Cellules **LFP sans cobalt**, refroidissement liquide intégré et pilotage algorithmique temps réel **Autobidder** (lissage de pointe, arbitrage réseau et couplage Superchargeurs V4).\n• Dimensions & Garantie : 8 800 × 1 650 × 2 785 mm (38 t) · Tarif indicatif : **${megaPrice.toLocaleString('fr-FR')} €** (sur allocation avec ingénierie dédiée) · Garantie performance **15 ans** + télémaintenance 24/7.`;
    } else if (mentionsPw && !mentionsMega) {
      reply = `Expertise Résidentielle **Tesla Powerwall 3** (${pw3?.sku ?? 'VA-ENG-PW3-13KWH'}) :\n• Capacité & Extensibilité : **13,5 kWh LFP** utile (extensible jusqu’à **94,5 kWh**), rendement aller-retour **97,5 %**.\n• Puissance & Onduleur : **11,04 kW en continu / 22,08 kW en crête** avec **onduleur solaire hybride 3 MPPT intégré** (jusqu’à 20 kW DC de panneaux solaires directement raccordés).\n• Tarif & Garantie : **${pwPrice.toLocaleString('fr-FR')} €** (livraison offerte US & FR, boîtier aluminium IP55/IP67 130 kg) · Garantie **10 ans** (≥ 70 % de capacité).\n• Marchés US (#1) & France (#2) : Centrales virtuelles (VPP) et Storm Watch aux États-Unis ; autoconsommation, optimisation heures creuses Tempo et secours automatique anti-coupure en France.`;
    } else {
      reply = `Division **Tesla Énergie** (États-Unis #1 · France #2) — Solutions de stockage certifiées :\n1. **Tesla Powerwall 3 (Résidentiel)** — **${pwPrice.toLocaleString('fr-FR')} €** : Batterie **13,5 kWh LFP** (extensible à 94,5 kWh), puissance **11,04 kW continu / 22,08 kW crête**, onduleur solaire hybride **3 MPPT intégré** (97,5 % rendement), IP67, garantie **10 ans**.\n2. **Tesla Megapack (Industriel & Réseau)** — **${megaPrice.toLocaleString('fr-FR')} €** : **3,9 à 5 MWh** et **2,5 MW** par unité LFP refroidie par liquide, pilotage IA **Autobidder** et garantie **15 ans** (déployé aux États-Unis à Lathrop/Texas et sur les parcs européens).`;
    }

    return {
      reply,
      agentName: chgAgent.name,
      agentRoleTitle: chgAgent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'Comparer Wall Connector Gen 3 et Universal NACS',
        'Superchargeurs V4 aux États-Unis vs France',
        'Simuler une acquisition avec Powerwall 3',
      ],
      recommendedPath: '/recharge#energie',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'link',
        label: 'Découvrir Powerwall 3 & Megapack (/recharge#energie)',
        path: '/recharge#energie',
        description: 'Spécifications complètes, ajout au panier ou devis pose certifiée',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 7B. Home Charging Hardware & AC/DC Speed Precision (US NACS & FR Type 2)
  // --------------------------------------------------------------------------
  if (isHomeChargingDomain) {
    const chgAgent = getAgentForVehicle('charging');
    const wc3 = ACCESSORIES_CATALOG.find((a) => a.id === 'acc-wall-connector');
    const uwc = ACCESSORIES_CATALOG.find((a) => a.id === 'acc-universal-wall-connector');
    const mobile = ACCESSORIES_CATALOG.find((a) => a.id === 'acc-mobile-connector');
    const type2 = ACCESSORIES_CATALOG.find((a) => a.id === 'acc-type2-cable');
    const p17 = ACCESSORIES_CATALOG.find((a) => a.id === 'acc-p17-nacs-adapter');

    const reply =
      lang !== 'fr' && lang !== 'es' && lang !== 'de'
        ? `${getNativeGreetingPrefix(lang)}Tesla Home & Mobile Charging Catalog (US #1 NACS · France #2 Type 2):\n• **Wall Connector Gen 3** — **€${Math.round((wc3?.priceCents ?? 53500) / 100)}** (free US/FR shipping): Up to **11.5 kW / 48A (US NACS)** or **22 kW 3-phase (France Type 2)**, 7.3 m cable, Wi-Fi & Powerwall sharing, up to +71 km/h (+44 mi/h), 4-year warranty.\n• **Universal Wall Connector (US Priority)** — **€${Math.round((uwc?.priceCents ?? 54000) / 100)}**: Built-in **NACS + J1772** plugs, 48A / 11.5 kW + bidirectional **Tesla Powershare**.\n• **Mobile Connector** — **€${Math.round((mobile?.priceCents ?? 20500) / 100)}**: 6 m IP55 cable, NEMA 5-15/14-50 (US) or Schuko/P17 (FR) up to **7.6 kW (32A)** (+48 km/h).\n• **Mennekes Type 2 Cable 7.5 m** — **€${Math.round((type2?.priceCents ?? 23900) / 100)}** (22 kW EU) · **P17 32A / NEMA 14-50 Adapter** — **€${Math.round((p17?.priceCents ?? 4800) / 100)}**.`
        : `Catalogue Officiel **Recharge à Domicile & Itinérance** (États-Unis #1 NACS · France #2 Type 2) :\n• **Wall Connector Gen 3** (**${Math.round((wc3?.priceCents ?? 53500) / 100)} €**, livraison offerte US & FR) : Câble fin **7,3 m**, jusqu’à **48 A / 11,5 kW aux États-Unis (NACS)** et **22 kW triphasé en France (Type 2)**, Wi-Fi, façade verre trempé IP55, partage dynamique & couplage Powerwall (**+71 km/h**, garantie 4 ans).\n• **Universal Wall Connector (Priorité États-Unis)** (**${Math.round((uwc?.priceCents ?? 54000) / 100)} €**) : Prises **NACS + J1772** intégrées, **48 A / 11,5 kW** et compatibilité **Tesla Powershare** (alimentation secours Cybertruck).\n• **Connecteur Mobile** (**${Math.round((mobile?.priceCents ?? 20500) / 100)} €**) : Câble 6 m IP55 livré avec prise domestique (NEMA 5-15 US / Schuko FR) et jusqu’à **7,6 kW (32 A)** (+48 km/h).\n• **Câble Type 2 Mennekes 7,5 m (22 kW EU)** : **${Math.round((type2?.priceCents ?? 23900) / 100)} €** · **Adaptateur P17 32A FR / NEMA 14-50 US** : **${Math.round((p17?.priceCents ?? 4800) / 100)} €**.\n• Temps repère (15 → 80 % sur 79 kWh) : ~4 h 30 à domicile en 11–11,5 kW (coût ~7,20 $ US ou ~9,25 € FR) contre ~19 min sur Superchargeur V4.`;

    return {
      reply,
      agentName: chgAgent.name,
      agentRoleTitle: chgAgent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'Réseau Superchargeur V4 États-Unis vs France',
        'Déployer des Superchargeurs en marque blanche B2B',
        'Powerwall 3 pour recharger à l’énergie solaire',
      ],
      recommendedPath: '/recharge#domicile',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'link',
        label: 'Voir bornes & simulateur de charge (/recharge#domicile)',
        path: '/recharge#domicile',
        description: 'Comparateur États-Unis (NACS) & France (Type 2) + ajout panier',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 7C. Superchargers V3/V4, Tariffs, Marque Blanche B2B & Fair Use Policy
  // --------------------------------------------------------------------------
  if (isSuperchargerDomain) {
    const chgAgent = getAgentForVehicle('charging');
    const isB2b = /\b(marque blanche|white.?label|for business|entreprise|h[oô]tel|fonci[eè]re|station|b2b|propri[eé]taire)\b/i.test(norm);
    const isFairUse = /\b(fair use|usage [eé]quitable|vtc|taxi|professionnel|abusif)\b/i.test(norm);

    let reply = '';
    if (isFairUse) {
      reply =
        lang !== 'fr'
          ? `${getNativeGreetingPrefix(lang)}Tesla Supercharger Fair Use Policy: Any promotional or complimentary Supercharging credits apply strictly to personal, non-commercial driving. Intensive commercial use (rideshare, taxis, delivery fleets, or autonomous test loops) is billed at standard Supercharger per-kWh rates ($0.26–$0.42/kWh US · €0.29–€0.38/kWh France). Businesses operating public stations should deploy **Supercharger for Business** white-label units.`
          : `Politique d’Usage Équitable des Superchargeurs (*Fair Use*) :\n• Les avantages promotionnels éventuels de Supercharge gratuite sont réservés à un usage **personnel et non commercial**.\n• Les usages intensifs (taxis, VTC, livraison, flottes de transport de personnes ou location commerciale) relèvent de la facturation standard au kWh (**$0.26–$0.42/kWh aux États-Unis** · **0,29–0,38 €/kWh en France**).\n• Pour équiper des sites professionnels, l’offre **Supercharger for Business (Marque Blanche)** permet de déployer 4 à 16+ bornes V4 clé en main avec libre tarification.`;
    } else if (isB2b) {
      reply =
        lang !== 'fr'
          ? `${getNativeGreetingPrefix(lang)}**Supercharger for Business (White-Label B2B · US & France)**: Deploy 325–500 kW V4 ultra-fast chargers under your own commercial brand (configurations: 4 V4 stalls 500 kW, 8 V4 stalls 1 MW, or 16+ stalls + Megapack). You retain full hardware ownership and kWh pricing control, while Tesla engineers deliver >99.95% uptime telemetry, 24/7 maintenance, and contactless + app billing.`
          : `Offre B2B **Supercharger for Business (Marque Blanche · États-Unis #1 & France #2)** :\n• Formats clés en main : **4 bornes V4 (500 kW)**, **8 bornes V4 (1 MW)** ou **16+ bornes V4 + Megapack** (lissage des pointes réseau).\n• Propriété & Revenus : Vous êtes propriétaire des bornes personnalisées à votre enseigne (hôtels, foncières, retail parks, flottes) et fixez librement le tarif au kWh.\n• Exploitation **> 99,95 %** : Télémétrie 24/7, paiement sans contact + application et maintenance assurés par l’ingénierie Tesla. Étude technique réalisable sous 24 h directement sur /recharge#marque-blanche ou par WhatsApp.`;
    } else if (lang !== 'fr') {
      reply = `${getNativeGreetingPrefix(lang)}Tesla Supercharger V3/V4 Network (>80,000 global stalls · US #1 · France #2):\n• **1. United States (Priority · NACS SAE J3400)**: **28,500+ US stalls**, **325–500 kW (V4)** supporting 800V Cybertruck & Roadster, **$0.26/kWh (off-peak) to $0.42/kWh (peak)**. Flagship corridors: Giga Texas Austin (48 V4 stalls), Santa Monica & Kettleman City I-5/I-10 (96 Solar+Megapack stalls), Barstow I-15 (64 stalls), Miami/Orlando I-95 (40 stalls).\n• **2. France & Europe (Secondary · CCS2)**: **1,900+ stalls in France** (16,000+ Europe), **250 kW (V3/V4)**, **€0.29–€0.38/kWh**. Key hubs: Beaune A6 (36 V4 stalls), Paris Vélizy/Saint-Denis (28 stalls), Bordeaux/Montauban A10/A62 (32 stalls), Marseille/Nice A7/A8 (24 stalls).\n• **B2B White-Label**: Deploy your own 4 to 16+ V4 stations (>99.95% uptime) with custom pricing.`;
    } else {
      reply = `Réseau **Superchargeur V3 & V4** (> 80 000 bornes mondiales · États-Unis #1 · France #2) :\n1. **États-Unis (Marché Prioritaire · NACS SAE J3400)** : Plus de **28 500 bornes**, puissance V4 **325 kW à 500 kW**, tarifs **$0.26 / kWh** (creuses) à **$0.42 / kWh** (pleines). Grands corridors : Giga Texas Austin (48 stalles V4), Santa Monica & Kettleman City I-5/I-10 (96 stalles solaires + Megapack), Barstow I-15 (64 stalles), Miami/Orlando I-95 (40 stalles).\n2. **France & Europe (Second Réseau · CCS2)** : Plus de **1 900 bornes en France** (16 000+ en Europe), puissance **250 kW V3/V4**, tarifs **0,29 €/kWh** (creuses) à **0,38 €/kWh** (pleines). Stations majeures : Aire de Beaune A6 (36 stalles V4), Paris Vélizy/Saint-Denis (28), Bordeaux/Montauban A10/A62 (32), Marseille/Nice A7/A8 (24).\n3. **Marque Blanche B2B** : Déploiement de 4 à 16+ bornes V4 (+ Megapack) sous votre enseigne avec disponibilité > 99,95 %.`;
    }

    return {
      reply,
      agentName: chgAgent.name,
      agentRoleTitle: chgAgent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'Demander un devis Superchargeur Marque Blanche B2B',
        'Simuler le temps & coût de charge (Simulateur)',
        'Voir le Wall Connector NACS / Type 2 à domicile',
      ],
      recommendedPath: isB2b ? '/recharge#marque-blanche' : '/recharge#superchargeur',
      needsHumanEscalation: false,
      actionWidget: isB2b
        ? {
            type: 'whatsapp_advisor',
            phoneNumber: settings.whatsappNumber,
            label: 'Demander une étude B2B Supercharger sur WhatsApp',
            prefilledMessage: 'Bonjour, je souhaite un devis Supercharger for Business (Marque Blanche).',
          }
        : {
            type: 'link',
            label: 'Simulateur & Hubs US / France (/recharge)',
            path: '/recharge#superchargeur',
            description: 'Calculez durée + coût (Domicile, Heures Creuses & Pleines)',
          },
    };
  }

  // --------------------------------------------------------------------------
  // 7D. Actualités Tesla US & France (/actualites & tesla.com/fr_fr/blog)
  // --------------------------------------------------------------------------
  if (isNewsDomain) {
    const reply =
      lang !== 'fr'
        ? `${getNativeGreetingPrefix(lang)}VoltAxis News Digest (Priority US · Secondary France — source: tesla.com/fr_fr/blog):\n1. **Robotaxi, Cybercab & Supervised FSD (US Priority)**: Expanding autonomous fleets in Austin (Texas) & California SF Bay Area using pure vision + Giga Texas Cortex clusters (**7+ billion km** driven).\n2. **80,000+ Superchargers Worldwide**: NACS (SAE J3400) standard across **28,500+ US stalls** + V4 cabinets up to 500 kW and **1,900+ stalls in France**.\n3. **Megapack & 1,000,000+ Powerwalls**: Record Lathrop California output & US Virtual Power Plants (VPP) with Autobidder.\n4. **New Model Y "Juniper" (622 km WLTP · from €33,390 FR / $44,990 US)** & **Model 3 Highland Ultra Red winter performance (702 km WLTP · 12.5 kWh/100 km)**.\n5. **Supercharger for Business (White-Label)**: >99.9% uptime commercial deployment.`
        : `Synthèse des **Actualités Tesla** (États-Unis #1 · France #2 — source officielle *tesla.com/fr_fr/blog*) :\n1. **Robotaxi, Cybercab & FSD Supervisée (États-Unis — Principal)** : Déploiements à Austin (Giga Texas / Cortex) et en Californie avec plus de **7 milliards de km** cumulés en vision pure sans LiDAR.\n2. **Plus de 80 000 Superchargeurs dans le monde (Fév. 2026)** : Standard NACS SAE J3400 aux États-Unis (**28 500+ bornes** jusqu’à 500 kW V4) et **1 900+ bornes en France**.\n3. **Megapack (Lathrop) & Cap 1 000 000+ Powerwalls** : Centrales virtuelles VPP Texas/Californie et pilotage réseau IA Autobidder.\n4. **Nouveau Model Y « Juniper »** : Design cyber-inspiré, bandeau arrière intégral, **622 km WLTP** (dès **33 390 €** avec bonus reprise 4 000 € + CEE 3 600 € France / **$44,990 US**).\n5. **Model 3 Highland en France & Supercharger Marque Blanche** : Retours hivernaux dans les Alpes à **12,5 kWh/100 km** (702 km WLTP) et offre B2B clé en main (>99,9 % dispo).`;

    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'En savoir plus sur Model Y Juniper vs Model 3',
        'Activer FSD Supervisée ou voir Powerwall 3',
        'Consulter le réseau Superchargeur V4 US & France',
      ],
      recommendedPath: '/actualites',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'link',
        label: 'Ouvrir le fil complet Actualités (/actualites)',
        path: '/actualites',
        description: 'Filtres États-Unis / France & articles détaillés',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 7E. Legal Notice, US CCPA / France RGPD, Cookies, Payments & 15 Continental Languages
  // --------------------------------------------------------------------------
  if (isLegalLangDomain) {
    const reply =
      lang !== 'fr'
        ? `${getNativeGreetingPrefix(lang)}VoltAxis Legal Framework, Privacy, Payments & 15 Global Languages:\n• **Privacy Priority — US (CCPA / CPRA) First, France (GDPR / CNIL) Second**: Zero resale of personal data. Full rights of access, correction, export, and deletion via dpo@voltaxis.io or your client account (/compte).\n• **Essential Cookies Only**: Strictly used to keep your session signed in, protect forms, and remember your cart, currency, and language — no intrusive advertising trackers.\n• **Payment Available on This Site**: Eligible vehicles, charging stations, energy batteries, and accessories can be paid directly on-site via MetaMask or 0% interest MY TESLA PLAN.\n• **15 Languages (3 per Continent)**:\n  - Americas: English, Español, Português\n  - Europe: Français, Deutsch, Italiano\n  - Africa: العربية (Arabic), Kiswahili, Hausa\n  - Asia: 中文 (Chinese), 日本語 (Japanese), हिन्दी (Hindi)\n  - Oceania: Te Reo Māori, Na Vosa Vakaviti (Fijian), Gagana Sāmoa`
        : `Informations Légales, Confidentialité, Paiement & Couverture Mondiale (**15 langues — 3 par continent**) :\n• **Confidentialité (États-Unis CCPA/CPRA en priorité · France RGPD/CNIL en second)** : Aucune revente de vos données. Accès, rectification, export personnel et suppression sous 30 jours via \`dpo@voltaxis.io\` ou votre espace client.\n• **Cookies strictement essentiels** : Mémorisation de votre session, sécurité de navigation, panier, devise et langue choisie, sans traceur publicitaire.\n• **Paiement disponible sur ce site** : Vous pouvez régler directement vos véhicules éligibles, bornes de recharge, batteries Powerwall/Megapack et accessoires via **MetaMask** ou **MY TESLA PLAN** (0 % d’intérêt bancaire).\n• **15 Langues couvrant les 5 continents (3 par continent)** :\n  – Amériques : English · Español · Português\n  – Europe : Français · Deutsch · Italiano\n  – Afrique : العربية (Arabe) · Kiswahili · Hausa\n  – Asie : 中文 (Chinois) · 日本語 (Japonais) · हिन्दी (Hindi)\n  – Océanie : Te Reo Māori · Na Vosa Vakaviti (Fidjien) · Gagana Sāmoa`;

    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'Voir le règlement par MetaMask (/commande)',
        'Politique d’usage équitable Superchargeurs',
        'Découvrir le catalogue véhicules 2026',
      ],
      recommendedPath: '/rgpd',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'link',
        label: 'Mentions Légales & Confidentialité (/rgpd)',
        path: '/rgpd',
        description: 'Priorité US CCPA/CPRA · Conformité France RGPD/CNIL',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 7F. Roadster Pack SpaceX, CPO Used Vehicles (SoH) & Multi-Model Comparison
  // --------------------------------------------------------------------------
  const isModelComparison =
    /\b(compar|vs|versus|diff[eé]rence|choisir entre|h[eé]sit|lequel|laquelle|meilleure?\s*autonomie|tous les mod[eè]les|gamme|sans plaque)\b/i.test(
      norm,
    );
  const isCpoInquiry =
    /\b(occasion|cpo|soh|sant[eé]\s*batterie|certifi[eé]e|rapport d['’]inspection)\b/i.test(norm);

  if (isRoadsterPackSpaceX) {
    const roadster = VEHICLE_CATALOG.find((v) => v.slug === 'roadster')!;
    const rAgent = getAgentForVehicle('roadster');
    const reply =
      lang !== 'fr'
        ? `${getNativeGreetingPrefix(lang)}**Tesla Roadster · New Generation & SpaceX Package**:\n• Priority Reservation Deposit: **€45,000** (~$50,000 USD) securing your Giga Texas production allocation.\n• Founder’s Series (SpaceX Package estimate): **€230,000** — Tri-Motor AWD, 800V–1000V carbon-titanium chassis, active ground effect, SpaceX cold-gas thrusters.\n• Performance: **0–100 km/h in 1.6 s (< 0.9 s with SpaceX Pack)**, top speed **> 400 km/h** (410 km/h Pack SpaceX), 200 kWh battery / 500 km WLTP / 1,000 kW ultra-fast architecture.`
        : `Fiche Experte **Tesla Roadster · Nouvelle Génération & Pack SpaceX** (${rAgent.name}) :\n• **Réservation Prioritaire** : Acompte d’allocation de **45 000 €** (~50 000 $ USD) pour sécuriser votre rang sur la ligne Giga Texas.\n• **Founder’s Series · Pack SpaceX** (estimation série complète **230 000 €**) : Châssis carbone-titane, effet de sol actif et propulseurs à gaz froid dérivés de SpaceX.\n• **Performances extrêmes** : 0 à 100 km/h en **1,6 s** (**< 0,9 s avec Pack SpaceX**), vitesse de pointe **> 400 km/h** (410 km/h), batterie **200 kWh** (architecture 800V–1000V).\n• Financement progressif éligible sur l’acompte ou série complète via MY TESLA PLAN.`;

    return {
      reply,
      agentName: rAgent.name,
      agentRoleTitle: rAgent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'Simuler MY TESLA PLAN sur la Tesla Roadster',
        'Configurer la Tesla Roadster (Pack SpaceX)',
        'Comparer avec Model S Plaid (2,1 s)',
      ],
      recommendedPath: '/vehicules/roadster',
      needsHumanEscalation: false,
      actionWidget: buildVehicleContextWidget(roadster, rAgent),
    };
  }

  if (isCpoInquiry && !options?.vehicleSlug) {
    const usedAgent = getAgentForVehicle('used');
    const usedCars = VEHICLE_CATALOG.filter((v) => v.condition === 'used');
    const lines = usedCars
      .map(
        (u) =>
          `• **${u.modelName} (${u.year})** — **${Math.round(u.variants[0].basePriceCents / 100).toLocaleString('fr-FR')} €** : ${u.usedDetails?.mileageKm.toLocaleString('fr-FR')} km, batterie certifiée **${u.usedDetails?.batteryHealthPct} % SoH**, ${u.variants[0].wltpRangeKm} km WLTP, rapport \`${u.usedDetails?.inspectionReportRef}\`, livraison ${u.deliveryEstimate}.`,
      )
      .join('\n');

    return {
      reply:
        lang !== 'fr'
          ? `${getNativeGreetingPrefix(lang)}Certified Pre-Owned (CPO) Tesla Inventory — 110-point inspection, verified SoH battery health, 12-month commercial warranty + remaining Tesla battery warranty, factory-clean without license plates:\n• Model 3 Propulsion (2023 · 28,400 km · 95% SoH): €29,900\n• Model Y Long Range AWD (2024 · 19,800 km · 96% SoH): €35,900`
          : `Parc **Occasions Certifiées (CPO)** sans plaque d’immatriculation — Inspection 110 points, état de santé batterie (SoH) mesuré, garantie commerciale 12 mois + garantie batterie constructeur résiduelle :\n${lines}`,
      agentName: usedAgent.name,
      agentRoleTitle: usedAgent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'Configurer ou réserver une Occasion Certifiée',
        'Simuler MY TESLA PLAN sur Model Y Occasion (35 900 €)',
        'Comparer avec un Model Y « Juniper » neuf',
      ],
      recommendedPath: '/vehicules?condition=used',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'link',
        label: 'Voir le parc Occasions Certifiées (/vehicules)',
        path: '/vehicules',
        description: 'Rapports d’inspection certifiés · 95–96 % SoH',
      },
    };
  }

  if (isModelComparison && !options?.vehicleSlug) {
    const reply =
      lang !== 'fr'
        ? `${getNativeGreetingPrefix(lang)}2026 Tesla Lineup Comparison (Clean factory vehicles without license plates):\n• **Model Y "Juniper" (SUV · Giga Berlin)**: From **€36,990** (€33,390 France net of €4k trade-in + €3.6k CEE bonus), **525–622 km WLTP**, 2,158 L cargo, full-width rear lightbar.\n• **Model 3 "Highland" Ultra Red (Sedan)**: Best range **up to 702 km WLTP** (12.5 kWh/100 km), from **€36,990** (€33,590 with incentives), Performance 0–100 in 3.1 s.\n• **Model S / X Palladium**: 600–634 km WLTP, Plaid 1,020 hp (2.1 s), from €92,990 / €99,990.\n• **Tesla Roadster Pack SpaceX**: €45,000 priority deposit (€230k series), **<0.9 s**, >400 km/h.\n• **CPO Certified Used**: Model 3 2023 (**€29,900** · 95% SoH) & Model Y LR 2024 (**€35,900** · 96% SoH).`
        : `Comparatif Précis de la Gamme **Tesla 2026** (véhicules d’usine sans plaque) :\n• **Tesla Model Y « Juniper » (SUV · Giga Berlin)** : Dès **36 990 € TTC** (**33 390 €** avec 4 000 € bonus reprise Tesla + 3 600 € prime CEE), **525 à 622 km WLTP**, coffre géant **2 158 L**, bandeau lumineux arrière intégral et écran arrière.\n• **Tesla Model 3 « Highland » Ultra Rouge (Berline)** : Championne d’efficience avec **jusqu’à 702 km WLTP** (Grande Autonomie Propulsion 44 990 € · 12,5 kWh/100 km), dès **36 990 € TTC** (**33 590 €** avec 3 000 € reprise + 400 € CEE), Performance en **3,1 s**.\n• **Model S & Model X Palladium** : Grand Tourisme & Falcon Wing 7 places (600–634 km WLTP, Plaid **1 020 ch en 2,1 s**) dès **92 990 € / 99 990 €**.\n• **Tesla Roadster · Pack SpaceX** : Acompte prioritaire **45 000 €** (série complète **230 000 €**), **< 0,9 s**, > 400 km/h.\n• **Occasions Certifiées (CPO)** : Model 3 2023 (**29 900 €** · 95 % SoH) & Model Y LR 2024 (**35 900 €** · 96 % SoH).`;

    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'Simuler MY TESLA PLAN sur Model Y « Juniper »',
        'Découvrir la Tesla Roadster Pack SpaceX',
        'Voir le catalogue complet (/vehicules)',
      ],
      recommendedPath: '/vehicules',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'link',
        label: 'Explorer toute la gamme (/vehicules)',
        path: '/vehicules',
        description: 'Neufs 2026, Roadster & Occasions Certifiées',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 7G. Marketing TCO / Battery / Range Strategy
  // --------------------------------------------------------------------------
  const isTcoOrBattery =
    /\b(tco|economie|[eé]conomie|thermique|rentabilit[eé]|batterie|lfp|nmc|recharge|autonomie|consommation|entretien)\b/i.test(
      norm,
    );

  if (isTcoOrBattery) {
    const refVehicle = focusedVehicle ?? VEHICLE_CATALOG[1]; // Model Y Juniper default
    const maxWltp = Math.max(...refVehicle.variants.map((vr) => vr.wltpRangeKm));
    const reply =
      lang !== 'fr'
        ? `${getNativeGreetingPrefix(lang)}TCO & Battery Engineering (${refVehicle.modelName}):\n• Energy Cost: Home charging via Wall Connector costs ~$3.20 / ~€2.80 per 100 km vs ~$12.50 / ~€11.50 in a gas vehicle (~€1,700–€2,400 annual savings over 20,000 km).\n• Battery Chemistry: Propulsion trims use LFP (daily 100% charging recommended); Long Range trims use NMC delivering up to ${maxWltp} km WLTP and 250 kW Supercharging (10–80% in ~25 min).`
        : `Analyse Marketing & Rentabilité (${refVehicle.modelName}) :\n• Économie d’énergie : En recharge domestique (Wall Connector 11,5 kW US / 22 kW FR heures creuses), 100 km coûtent ~2,80 € contre ~11,50 € en thermique (soit ~1 700 € à 2 400 € économisés par an pour 20 000 km).\n• Entretien réduit : Aucune vidange, ni boîte de vitesses, ni embrayage ; freinage régénératif préservant les plaquettes jusqu’à 150 000 km.\n• Batterie & Recharge : Charge rapide 250 kW (10 → 80 % en ~25 min sur Supercharger V3/V4). Versions Propulsion en LFP (rechargeable à 100 % au quotidien) ; versions Grande Autonomie en NMC jusqu’à ${maxWltp} km WLTP.`;

    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        `Simuler MY TESLA PLAN sur la ${refVehicle.modelName}`,
        'Comparer Model 3 Highland vs Model Y Juniper',
        'Voir le Wall Connector & Superchargeur V4 (/recharge)',
      ],
      recommendedPath: `/vehicules/${refVehicle.slug}`,
      needsHumanEscalation: false,
      actionWidget: buildVehicleContextWidget(refVehicle, agent),
    };
  }

  // --------------------------------------------------------------------------
  // 8. Cybertruck Regulatory Handling
  // --------------------------------------------------------------------------
  if (focusedVehicle?.slug === 'cybertruck' || /\b(cybertruck|cyber)\b/i.test(norm)) {
    const reply =
      lang === 'en'
        ? 'Regulatory notice: The Tesla Cybertruck is NOT homologated or road-legal for public registration in France and the European Union due to pedestrian safety regulations and gross vehicle weight (>3.5t). As your specialist, I recommend exploring the Model X or Model Y, immediately deliverable in France.'
        : 'Information Réglementaire & Conseil Stratégique : Le Tesla Cybertruck n’est PAS commercialisable ni homologable en France et dans l’UE (normes d’absorption de choc piétons et PTAC supérieur au permis B). Pour bénéficier immédiatement de l’architecture flagship Tesla avec livraison sous 2 à 3 semaines, je vous recommande la Model X ou la Model Y.';

    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'Découvrir la Tesla Model X (7 places)',
        'Découvrir la Tesla Model Y (Giga Berlin)',
        'Parler à un conseiller réglementaire',
      ],
      recommendedPath: '/vehicules',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'link',
        label: 'Voir les Tesla homologuées en France',
        path: '/vehicules',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 9. Specific Vehicle Commercial, Technical & Variants Deep-Dive
  // --------------------------------------------------------------------------
  if (focusedVehicle) {
    const variantsList = focusedVehicle.variants
      .map(
        (vr) =>
          `• ${vr.name} : ${vr.wltpRangeKm} km WLTP · 0-100 km/h en ${vr.acceleration0100Sec} s · ${(vr.basePriceCents / 100).toLocaleString('fr-FR')} € TTC (${vr.stockCount} en stock)`,
      )
      .join('\n');

    const reply = `${agent.name} · Fiche Experte ${focusedVehicle.modelName} (${focusedVehicle.generation}) :\n${variantsList}\n\n• Délai : ${focusedVehicle.deliveryEstimate}\n• Garantie : ${focusedVehicle.warrantySummary}\n• Conseil stratégique : ${agent.marketingHighlight}`;

    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        `Simuler MY TESLA PLAN sur ${focusedVehicle.modelName}`,
        `Configurer la ${focusedVehicle.modelName} sur mesure`,
        'Calculer l’économie (TCO) vs véhicule thermique',
      ],
      recommendedPath: `/configurateur?model=${focusedVehicle.id}`,
      needsHumanEscalation: false,
      actionWidget: buildVehicleContextWidget(focusedVehicle, agent),
    };
  }

  // --------------------------------------------------------------------------
  // 10. Saved Configuration / Configurator
  // --------------------------------------------------------------------------
  const isConfigurator =
    /\b(configur|devis|personnalis|couleur|jante|int[eé]rieur|wall connector|options|prix tesla|quote)\b/i.test(
      norm,
    );

  if (isConfigurator) {
    if (ctx.isAuthenticated && ctx.savedConfig) {
      const cfg = ctx.savedConfig;
      return {
        reply: `Votre devis enregistré (${cfg.modelName} — ${cfg.totalPriceEur.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} TTC) est prêt. Vous pouvez le reprendre directement pour bloquer votre allocation ou le transformer en échéancier MY TESLA PLAN.`,
        agentName: agent.name,
        agentRoleTitle: agent.roleTitle,
        detectedLanguage: lang,
        anticipatorySuggestions: [
          'Reprendre ma configuration',
          'Simuler l’acompte MY TESLA PLAN',
          'Comparer avec un autre modèle',
        ],
        recommendedPath: '/configurateur',
        needsHumanEscalation: false,
        actionWidget: {
          type: 'config_resume',
          modelName: cfg.modelName,
          totalPriceEur: cfg.totalPriceEur,
          targetUrl: '/configurateur',
        },
      };
    }

    return {
      reply:
        lang === 'en'
          ? 'Our interactive configurator lets you customize your Tesla: variant selection, multi-coat paint, wheels, interior, Enhanced Autopilot, and certified accessories with a live EUR TTC quote.'
          : 'Notre configurateur en direct vous permet de composer votre Tesla (version, peinture multicouche, jantes, habitacle, Autopilot amélioré et accessoires) avec chiffrage instantané EUR TTC et calcul immédiat d’acompte MY TESLA PLAN.',
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'Configurer une Model Y',
        'Configurer une Model 3 Highland',
        'Comparer nos modèles côte à côte',
      ],
      recommendedPath: '/configurateur',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'link',
        label: 'Ouvrir le configurateur Tesla',
        path: '/configurateur',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 11. Accessories
  // --------------------------------------------------------------------------
  if (/\b(accessoire|tapis|barres de toit|porte-v[eé]lo|fsd|autopilot|boutique)\b/i.test(norm)) {
    return {
      reply:
        lang !== 'fr'
          ? `${getNativeGreetingPrefix(lang)}VoltAxis offers ${ACCESSORIES_CATALOG.length} verified Tesla accessories & energy systems: Powerwall 3 (€7,499), Megapack (€1,050,000), Wall Connector Gen 3 (€535), Universal Wall Connector (€540), Mobile Connector (€205), Supervised FSD (€7,500), Model 3 Highland floor mats (€215), and Model Y roof racks (€500).`
          : `VoltAxis propose ${ACCESSORIES_CATALOG.length} équipements, batteries et accessoires Tesla officiels : Powerwall 3 (7 499 €), Megapack (1 050 000 €), Wall Connector Gen 3 (535 €), Universal Wall Connector NACS (540 €), Connecteur Mobile (205 €), Câble Type 2 22 kW (239 €), FSD Supervisée (7 500 €), tapis Model 3 Highland (215 €) et barres de toit Model Y (500 €).`,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions: [
        'Voir la boutique accessoires',
        'Wall Connector NACS (US) vs Type 2 (France)',
        'Powerwall 3 & stockage résidentiel',
      ],
      recommendedPath: '/accessoires',
      needsHumanEscalation: false,
      actionWidget: {
        type: 'link',
        label: 'Visiter la boutique accessoires',
        path: '/accessoires',
      },
    };
  }

  // --------------------------------------------------------------------------
  // 12. General Welcome & Strategic Discovery (15 Languages Across 5 Continents)
  // --------------------------------------------------------------------------
  const isGreeting = isGreetingCheck;
  if (isGreeting || norm.length < 10) {
    let reply = '';
    if (ctx.isStaff) {
      reply = `Bonjour ${ctx.fullName || 'Opérateur'}. Je suis ${agent.name}. Vos outils de pilotage, validations MetaMask et relais clients en direct sont actifs.`;
    } else if (ctx.isAuthenticated) {
      const ordersTxt =
        ctx.ordersList.length > 0
          ? ` Vous avez ${ctx.ordersList.length} commande(s) en suivi (${ctx.ordersList[0].orderNumber} à l’étape ${ctx.ordersList[0].currentStep}/15).`
          : '';
      const plansTxt =
        ctx.plansList.length > 0
          ? ` Dossier plan actif : #${ctx.plansList[0].planNumber}${ctx.plansList[0].nextInstallment ? ` (prochaine échéance : ${ctx.plansList[0].nextInstallment.amountEur} €)` : ''}.`
          : '';
      reply = `Bonjour ${ctx.fullName || ctx.email?.split('@')[0] || ''} ! Je suis ${agent.name} (${agent.roleTitle}).${ordersTxt}${plansTxt} Sur quel véhicule, borne de recharge ou projet énergie souhaitez-vous avancer aujourd’hui ?`;
    } else {
      reply = `Bonjour et bienvenue sur VoltAxis ! Je suis ${agent.name}, votre expert précis sur toute l’architecture du site : gamme Tesla 2026 (Model Y « Juniper », Model 3 Highland, Roadster Pack SpaceX, Occasions Certifiées), recharge US NACS & France Type 2 (Wall Connector, Superchargeurs V4, Marque Blanche B2B), Powerwall 3 / Megapack, actualités États-Unis & France, MY TESLA PLAN et marchés TSLA & SpaceX.`;
    }

    if (lang === 'es') {
      reply = `¡Hola y bienvenido a VoltAxis! Soy ${agent.name}. Domino toda la plataforma: gama Tesla 2026 (Model Y Juniper, Model 3, Roadster Pack SpaceX, CPO), recarga EE. UU. (NACS) y Francia (CCS2/Tipo 2), Powerwall 3, Megapack, noticias, MY TESLA PLAN y mercados TSLA/SpaceX.`;
    } else if (lang === 'pt') {
      reply = `Olá e bem-vindo à VoltAxis! Sou ${agent.name}. Posso detalhar veículos Tesla 2026, carregadores Wall Connector NACS/Tipo 2, Powerwall 3, Megapack, Supercharger V4, notícias, MY TESLA PLAN e mercados TSLA & SpaceX.`;
    } else if (lang === 'de') {
      reply = `Hallo und willkommen bei VoltAxis! Ich bin ${agent.name}, Ihr Experte für alle Tesla-Modelle 2026, Wall Connector (US NACS & Frankreich Typ 2), Supercharger V4, Powerwall 3, Megapack, aktuelle News, MY TESLA PLAN sowie TSLA & SpaceX.`;
    } else if (lang === 'it') {
      reply = `Buongiorno e benvenuto su VoltAxis! Sono ${agent.name}. Posso rispondere con precisione su modelli Tesla 2026, ricarica USA/Francia, Powerwall 3, Megapack, Supercharger V4, notizie, MY TESLA PLAN e mercati TSLA/SpaceX.`;
    } else if (lang !== 'fr') {
      reply = ctx.isAuthenticated
        ? `${getNativeGreetingPrefix(lang)}Hello ${ctx.fullName || 'valued client'}! I am ${agent.name}. Your private dossiers are securely isolated. How may I assist with your Tesla vehicle, charging & energy gear, MY TESLA PLAN schedule, or TSLA/SpaceX market intelligence?`
        : `${getNativeGreetingPrefix(lang)}Hello and welcome to VoltAxis! I am ${agent.name}, your precision specialist across 15 global languages covering 2026 Tesla models (Model Y Juniper, Model 3 Highland, Roadster SpaceX Pack), US (NACS) & France (CCS2) charging, Powerwall 3, Megapack, Supercharger for Business, news, MY TESLA PLAN, and TSLA/SpaceX markets.`;
    }

    return {
      reply,
      agentName: agent.name,
      agentRoleTitle: agent.roleTitle,
      detectedLanguage: lang,
      anticipatorySuggestions:
        lang !== 'fr'
          ? [
              'Compare Model Y Juniper & Model 3 Highland',
              'Wall Connector NACS (US) & Supercharger V4',
              'Powerwall 3 & Megapack specs + pricing',
            ]
          : [
              'Comparer Model Y « Juniper » & Model 3 Highland',
              'Wall Connector NACS (US), Superchargeurs V4 & Marque Blanche',
              'Powerwall 3, Megapack & Actualités Robotaxi',
            ],
      recommendedPath: ctx.isAuthenticated ? '/compte' : '/vehicules',
      needsHumanEscalation: false,
      actionWidget:
        ctx.isAuthenticated && (ctx.plansList.length > 0 || ctx.ordersList.length > 0)
          ? {
              type: 'dossier_switcher',
              plans: ctx.plansList.map((p) => ({
                planNumber: p.planNumber,
                vehicleLabel: p.vehicleLabel,
                totalEur: p.totalEur,
                paidEur: p.paidEur,
                remainingEur: p.remainingEur,
                frequency: p.frequency,
                nextDueDate: p.nextInstallment?.dueDate ?? null,
                nextAmountEur: p.nextInstallment?.amountEur ?? null,
                nextAmountEth: p.nextInstallment?.amountEth ?? null,
              })),
              orders: ctx.ordersList.map((o) => ({
                orderNumber: o.orderNumber,
                vehicleLabel: o.vehicleLabel,
                currentStep: o.currentStep,
                stepLabel: o.stepLabel,
                totalEur: o.totalEur,
              })),
            }
          : {
              type: 'link',
              label: ctx.isAuthenticated ? 'Accéder à mon tableau de bord' : 'Explorer le catalogue Tesla',
              path: ctx.isAuthenticated ? '/compte' : '/vehicules',
            },
    };
  }

  // --------------------------------------------------------------------------
  // 13. Precision Multi-Domain Discovery Fallback (Non-Generic)
  // --------------------------------------------------------------------------
  const fallbackReply =
    lang !== 'fr'
      ? `${getNativeGreetingPrefix(lang)}As your VoltAxis specialist (${agent.name}), I can give exact figures on any subject across the site:\n• **2026 Vehicles**: Model Y Juniper (€36,990 / 622 km), Model 3 Highland (€36,990 / 702 km), Roadster SpaceX Pack (€45k deposit), CPO Certified Used (95–96% SoH).\n• **Charging & Energy (US #1 · FR #2)**: Wall Connector Gen 3 (€535), Universal NACS (€540), Superchargers V4 (325–500 kW US / 250 kW FR), White-Label B2B, Powerwall 3 (€7,499 · 13.5 kWh) & Megapack (€1.05M · 5 MWh).\n• **Finance, News & Privacy**: MY TESLA PLAN 0% interest, MetaMask ETH checkout, TSLA/SpaceX live markets, US/FR news, CCPA/RGPD & 15 languages.\nWhich topic should we drill into?`
      : `Pour vous répondre avec exactitude (${agent.name}), précisez le sujet que vous souhaitez chiffrer ou explorer :\n• **Véhicules 2026** : Model Y « Juniper » (dès 33 390 € avec aides · 622 km WLTP), Model 3 Highland (jusqu’à 702 km WLTP), Tesla Roadster Pack SpaceX (acompte 45 000 € · < 0,9 s) ou Occasions Certifiées (95–96 % SoH).\n• **Recharge & Énergie (États-Unis #1 · France #2)** : Wall Connector Gen 3 (535 €), Universal NACS (540 €), Superchargeurs V4 (325–500 kW US / 250 kW FR), Marque Blanche B2B, Powerwall 3 (7 499 € · 13,5 kWh LFP) & Megapack (1 050 000 € · 5 MWh).\n• **Financement, Actualités & Cadre Légal** : MY TESLA PLAN (0 % intérêt), paiement MetaMask sur le site, marchés TSLA/SpaceX, actualités Robotaxi/80k Superchargeurs, CCPA/RGPD & 15 langues.\nSur quel point souhaitez-vous des chiffres précis ?`;

  return {
    reply: fallbackReply,
    agentName: agent.name,
    agentRoleTitle: agent.roleTitle,
    detectedLanguage: lang,
    anticipatorySuggestions:
      lang !== 'fr'
        ? [
            'Compare Model Y Juniper vs Model 3 Highland',
            'Powerwall 3 & Wall Connector NACS specs',
            'Robotaxi news, Roadster SpaceX & TSLA markets',
          ]
        : [
            'Comparer Model Y Juniper & Model 3 Highland',
            'Tarifs & specs Powerwall 3, Wall Connector et Superchargeurs V4',
            'Actualités Robotaxi, Roadster Pack SpaceX & Mentions légales',
          ],
    recommendedPath: currentPage === '/investissement' ? '/investissement' : '/vehicules',
    needsHumanEscalation: false,
    actionWidget: {
      type: 'whatsapp_advisor',
      phoneNumber: settings.whatsappNumber,
      label: 'Échanger avec un conseiller sur WhatsApp',
    },
  };
}
