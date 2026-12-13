export interface VehicleAgentPersona {
  id: string;
  name: string;
  roleTitle: string;
  specialtySummary: string;
  modelSlugs: string[];
  commercialAngle: string;
  marketingHighlight: string;
  financialHint: string;
}

export const VEHICLE_AGENTS: VehicleAgentPersona[] = [
  {
    id: 'agent-model-3',
    name: 'Lucas Mercier',
    roleTitle: 'Agent Spécialiste Model 3 Highland',
    specialtySummary: 'Berlines aérodynamiques · Efficience WLTP · Flottes & Longs Trajets',
    modelSlugs: ['model-3'],
    commercialAngle: 'Vitrage acoustique 360°, jusqu’à 702 km WLTP et charge 250 kW.',
    marketingHighlight: 'Meilleur coût au kilomètre du segment premium électrique en Europe.',
    financialHint: 'Accessible dès 20 % d’acompte sur MY TESLA PLAN avec versements ajustables.',
  },
  {
    id: 'agent-model-y',
    name: 'Élodie Vance',
    roleTitle: 'Agent Experte Model Y & Famille',
    specialtySummary: 'SUV Giga Berlin · Volume 2 158 L · Polyvalence Familiale & Pro',
    modelSlugs: ['model-y'],
    commercialAngle: 'Production européenne Giga Berlin, disponibilité immédiate en France.',
    marketingHighlight: 'N°1 des SUV électriques : sécurité 5 étoiles Euro NCAP et coffre record.',
    financialHint: 'Plan d’acquisition progressif sans crédit bancaire ni intérêts usuraires.',
  },
  {
    id: 'agent-model-s',
    name: 'Marc Delacroix',
    roleTitle: 'Agent Flagship Model S & Plaid',
    specialtySummary: 'Grand Tourisme · Architecture Palladium · Performances 1 020 ch',
    modelSlugs: ['model-s'],
    commercialAngle: '0 à 100 km/h dès 2,1 s (Plaid) et architecture thermique tri-moteur.',
    marketingHighlight: 'La berline de grand tourisme la plus rapide et autonome de sa catégorie.',
    financialHint: 'Gestion patrimoniale dédiée et règlement sécurisé on-chain par tranches.',
  },
  {
    id: 'agent-model-x',
    name: 'Sophie Renaud',
    roleTitle: 'Agent Conseillère Model X',
    specialtySummary: 'SUV Prestige Falcon Wing · 6 ou 7 places · Remorquage & Grands Voyages',
    modelSlugs: ['model-x'],
    commercialAngle: 'Portes Falcon Wing motorisées, pare-brise panoramique et jusqu’à 7 places.',
    marketingHighlight: 'Confort de classe affaires pour toute la famille ou la mobilité dirigeant.',
    financialHint: 'Échéancier MY TESLA PLAN sur mesure et suivi prioritaire en 15 étapes.',
  },
  {
    id: 'agent-roadster',
    name: 'Julien Valmont',
    roleTitle: 'Agent Hypercar Tesla Roadster',
    specialtySummary: 'Pack SpaceX · Tri-Motor AWD · Réservations Prioritaires',
    modelSlugs: ['roadster'],
    commercialAngle: '0 à 100 km/h dès 0,9 s (Pack SpaceX), >400 km/h et architecture 800V–1000V.',
    marketingHighlight: 'Aérodynamique active par effet de sol et propulseurs à gaz froid dérivés de SpaceX.',
    financialHint: 'Réservation prioritaire par acompte de 45 000 € avec suivi dédié de file d’allocation.',
  },
  {
    id: 'agent-cybertruck',
    name: 'Claire Laurent',
    roleTitle: 'Agent Experte Homologation UE',
    specialtySummary: 'Réglementation France/Europe · Alternatives Homologuées Immédiates',
    modelSlugs: ['cybertruck'],
    commercialAngle: 'Modèle non homologué en Europe (sécurité piétons & PTAC > 3,5 t).',
    marketingHighlight: 'Orientation immédiate vers Model X ou Model Y livrables sous 3 semaines.',
    financialHint: 'Aucune prise de commande sur modèle non immatriculable — protection totale du client.',
  },
  {
    id: 'agent-used',
    name: 'Antoine Girard',
    roleTitle: 'Agent Expert Occasions Certifiées',
    specialtySummary: 'Diagnostic Batterie SoH · Historique Vérifié · Disponibilité Immédiate',
    modelSlugs: ['model-3-used', 'model-y-used', 'model-s-used'],
    commercialAngle: 'Inspection multi-points certifiée et état de santé batterie (SoH) mesuré.',
    marketingHighlight: 'Accès à l’écosystème Tesla au meilleur ratio prix/kilométrage garanti.',
    financialHint: 'Acompte réduit et échéancier accéléré disponibles sur stock certifié.',
  },
  {
    id: 'agent-charging',
    name: 'Sébastien Morel',
    roleTitle: 'Agent Spécialiste Recharge & Énergie (US / FR)',
    specialtySummary: 'Wall Connector NACS & Type 2 · Powerwall 3 · Megapack · Supercharger Business',
    modelSlugs: ['charging', 'recharge', 'energie', 'powerwall', 'megapack', 'wall-connector', 'mobile-connector', 'acc-'],
    commercialAngle: 'Déploiement résidentiel et industriel aux États-Unis (NACS / Powershare) et en France (22 kW / LFP).',
    marketingHighlight: 'Compatibilité garantie 100 % véhicules Tesla, onduleur hybride Powerwall 3 et gestion réseau.',
    financialHint: 'Livraison offerte sur bornes & connecteurs ou intégration directe à votre dossier d’acquisition.',
  },
];

export const DEFAULT_CONCIERGE_AGENT: VehicleAgentPersona = {
  id: 'agent-voltaxis-general',
  name: 'Camille Moreau',
  roleTitle: 'Directrice Conciergerie Commerciale & Finance',
  specialtySummary: 'Catalogue Tesla · MY TESLA PLAN · Marchés TSLA & SpaceX',
  modelSlugs: [],
  commercialAngle: 'Accompagnement stratégique complet de la configuration à la remise des clés.',
  marketingHighlight: 'Conseil objectif basé sur votre usage réel et vos priorités budgétaires.',
  financialHint: 'Cloisonnement strict de chaque dossier client et suivi transparent en 15 étapes.',
};

export function getAgentForVehicle(modelIdOrSlug?: string | null): VehicleAgentPersona {
  if (!modelIdOrSlug) return DEFAULT_CONCIERGE_AGENT;
  const key = modelIdOrSlug.toLowerCase();
  if (key.includes('used') || key.includes('occasion')) {
    return VEHICLE_AGENTS.find((a) => a.id === 'agent-used') ?? DEFAULT_CONCIERGE_AGENT;
  }
  if (
    key.startsWith('acc-') ||
    key.includes('powerwall') ||
    key.includes('megapack') ||
    key.includes('connector') ||
    key.includes('charging') ||
    key.includes('recharge')
  ) {
    return VEHICLE_AGENTS.find((a) => a.id === 'agent-charging') ?? DEFAULT_CONCIERGE_AGENT;
  }
  const exact = VEHICLE_AGENTS.find((a) => a.modelSlugs.some((s) => key === s || key.includes(s)));
  return exact ?? DEFAULT_CONCIERGE_AGENT;
}
