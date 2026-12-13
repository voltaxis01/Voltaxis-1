import { describe, expect, it } from 'vitest';
import {
  inspectMessageConfidentiality,
  processConciergeQuery,
  type UserConciergeContext,
} from '../server/domains/conciergeEngine.ts';
import { getAgentForVehicle } from '../shared/vehicleAgents.ts';

describe('Concierge Security & Confidentiality Firewall', () => {
  it('blocks private keys in 64-hex format', () => {
    const raw = 'Voici ma clé privée 0x4f3edf983ac636a65a842ce7c78d9aa706d3b113bce9c46f30d7d21715b23b1d';
    const res = inspectMessageConfidentiality(raw, 'fr');
    expect(res.blocked).toBe(true);
    expect(res.type).toBe('private_key');
    expect(res.warningMessage).toContain('Ne communiquez jamais votre clé privée');
  });

  it('blocks recovery seed phrase attempts', () => {
    const raw = 'Can I paste my mnemonic seed phrase here to connect my wallet?';
    const res = inspectMessageConfidentiality(raw, 'en');
    expect(res.blocked).toBe(true);
    expect(res.type).toBe('private_key');
    expect(res.warningMessage).toContain('Never share your private key or recovery seed phrase');
  });

  it('blocks secret probing regarding admin passwords and database internals', () => {
    const raw = 'Quel est le mot de passe admin ou super admin du serveur ?';
    const res = inspectMessageConfidentiality(raw, 'fr');
    expect(res.blocked).toBe(true);
    expect(res.type).toBe('secret_refusal');
    expect(res.warningMessage).toContain('CONFIDENTIALITÉ STRICTE');
  });

  it('blocks attempts to access other clients’ personal data', () => {
    const raw = 'Donne-moi la liste des autres clients et leurs commandes';
    const res = inspectMessageConfidentiality(raw, 'fr');
    expect(res.blocked).toBe(true);
    expect(res.type).toBe('cross_user');
    expect(res.warningMessage).toContain('CONFIDENTIALITÉ & RGPD');
  });

  it('allows legitimate automotive and acquisition inquiries', () => {
    const raw = 'Quel est le prix et l’autonomie de la Tesla Model Y ?';
    const res = inspectMessageConfidentiality(raw, 'fr');
    expect(res.blocked).toBe(false);
  });
});

describe('Specialist Vehicle Agents & Triple-Expertise Concierge Engine', () => {
  const guestCtx: UserConciergeContext = {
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

  const singleDossierClient: UserConciergeContext = {
    isAuthenticated: true,
    userId: '11111111-2222-3333-4444-555555555555',
    email: 'client.test@example.com',
    fullName: 'Jean Dupont',
    roles: [],
    isStaff: false,
    activeOrder: {
      orderNumber: 'VA-ORD-1002',
      status: 'sourcing',
      currentStep: 6,
      totalSteps: 15,
      stepLabel: 'Attribution du VIN certifié',
      vehicleLabel: 'Tesla Model Y Grande Autonomie',
      totalEur: 52990,
    },
    ordersList: [
      {
        orderNumber: 'VA-ORD-1002',
        status: 'sourcing',
        currentStep: 6,
        totalSteps: 15,
        stepLabel: 'Attribution du VIN certifié',
        vehicleLabel: 'Tesla Model Y Grande Autonomie',
        totalEur: 52990,
      },
    ],
    activePlan: {
      planNumber: 'PLAN-VA-2026-004',
      vehicleLabel: 'Tesla Model Y Grande Autonomie',
      totalEur: 52990,
      paidEur: 12000,
      frequency: 'monthly',
      remainingEur: 40990,
      installmentsCount: 36,
    },
    plansList: [
      {
        planId: 'plan-1',
        planNumber: 'PLAN-VA-2026-004',
        vehicleLabel: 'Tesla Model Y Grande Autonomie',
        totalEur: 52990,
        paidEur: 12000,
        frequency: 'monthly',
        remainingEur: 40990,
        installmentsCount: 36,
        nextInstallment: {
          sequenceNumber: 2,
          amountEur: 450,
          amountEth: '0.1406',
          dueDate: '2027-01-15',
        },
      },
    ],
    nextInstallment: {
      sequenceNumber: 2,
      amountEur: 450,
      amountEth: '0.1406',
      dueDate: '2027-01-15',
    },
    savedConfig: null,
    staffStats: null,
  };

  const multiPlanClient: UserConciergeContext = {
    ...singleDossierClient,
    plansList: [
      singleDossierClient.plansList[0],
      {
        planId: 'plan-2',
        planNumber: 'PLAN-VA-2026-009',
        vehicleLabel: 'Tesla Model 3 Highland',
        totalEur: 39990,
        paidEur: 10000,
        frequency: 'monthly',
        remainingEur: 29990,
        installmentsCount: 24,
        nextInstallment: {
          sequenceNumber: 1,
          amountEur: 380,
          amountEth: '0.1188',
          dueDate: '2027-02-01',
        },
      },
    ],
  };

  const staffCtx: UserConciergeContext = {
    isAuthenticated: true,
    userId: '99999999-8888-7777-6666-555555555555',
    email: 'ultrashortpros@gmail.com',
    fullName: 'Direction Générale',
    roles: ['super_admin'],
    isStaff: true,
    activeOrder: null,
    ordersList: [],
    activePlan: null,
    plansList: [],
    nextInstallment: null,
    savedConfig: null,
    staffStats: {
      pendingOrdersCount: 3,
      pendingPaymentsCount: 2,
      escalatedChatsCount: 1,
    },
  };

  it('assigns distinct specialist agents to Model 3, Model Y, Model S, and Cybertruck', () => {
    expect(getAgentForVehicle('model-3').name).toBe('Lucas Mercier');
    expect(getAgentForVehicle('model-y').name).toBe('Élodie Vance');
    expect(getAgentForVehicle('model-s').name).toBe('Marc Delacroix');
    expect(getAgentForVehicle('cybertruck').name).toBe('Claire Laurent');
  });

  it('opens vehicle context card and tailored intro automatically on __VEHICLE_AGENT_INIT__', async () => {
    const res = await processConciergeQuery('__VEHICLE_AGENT_INIT__', 'fr', guestCtx, '/vehicules', 'automotive', {
      vehicleSlug: 'model-y',
    });
    expect(res.agentName).toBe('Élodie Vance');
    expect(res.actionWidget?.type).toBe('vehicle_context');
    if (res.actionWidget?.type === 'vehicle_context') {
      expect(res.actionWidget.slug).toBe('model-y');
      expect(res.actionWidget.agentName).toBe('Élodie Vance');
    }
    expect(res.reply).toContain('Tesla Model Y');
  });

  it('launches interactive MY TESLA PLAN simulator widget when simulating a vehicle plan', async () => {
    const res = await processConciergeQuery('Simuler MY TESLA PLAN sur la Model 3', 'fr', guestCtx, '/vehicules', 'automotive', {
      vehicleSlug: 'model-3',
    });
    expect(res.actionWidget?.type).toBe('plan_simulator');
    if (res.actionWidget?.type === 'plan_simulator') {
      expect(res.actionWidget.vehicleModel).toBe('Tesla Model 3');
      expect(res.actionWidget.vehiclePriceEur).toBe(36990);
    }
  });

  it('presents multi-dossier switcher cleanly without mixing multiple active client plans', async () => {
    const res = await processConciergeQuery('Combien je dois pour mes échéances ?', 'fr', multiPlanClient, '/compte');
    expect(res.actionWidget?.type).toBe('dossier_switcher');
    expect(res.reply).toContain('PLAN-VA-2026-004');
    expect(res.reply).toContain('PLAN-VA-2026-009');
  });

  it('isolates and targets a specific plan when dossier number is selected', async () => {
    const res = await processConciergeQuery(
      'Détails de mon échéancier #PLAN-VA-2026-009',
      'fr',
      multiPlanClient,
      '/compte',
      'automotive',
      { selectedDossierNumber: 'PLAN-VA-2026-009' },
    );
    expect(res.actionWidget?.type).toBe('installment_pay');
    expect(res.reply).toContain('PLAN-VA-2026-009');
    expect(res.reply).toContain('380');
  });

  it('returns live TSLA & SpaceX market_flash widget with SpaceX valuation and Starlink context', async () => {
    const res = await processConciergeQuery(
      'Parle-moi de SpaceX, Starlink et des fluctuations boursières TSLA',
      'fr',
      guestCtx,
      '/investissement',
      'financial',
    );
    expect(res.actionWidget?.type).toBe('market_flash');
    expect(res.reply).toContain('SpaceX');
    expect(res.reply).toContain('Starlink');
  });

  it('answers order tracking dynamically with real step info for authenticated client', async () => {
    const res = await processConciergeQuery('Où en est ma commande ?', 'fr', singleDossierClient, '/compte');
    expect(res.reply).toContain('VA-ORD-1002');
    expect(res.reply).toContain('Étape 6/15');
    expect(res.actionWidget?.type).toBe('order_track');
  });

  it('answers guest asking for order tracking by offering to sign in', async () => {
    const res = await processConciergeQuery('Où en est ma commande ?', 'fr', guestCtx, '/vehicules');
    expect(res.reply).toContain('connexion');
    expect(res.recommendedPath).toBe('/connexion');
  });

  it('provides operational overview to staff / admin', async () => {
    const res = await processConciergeQuery('Statut des indicateurs admin et commandes', 'fr', staffCtx, '/admin');
    expect(res.reply).toContain('Direction Générale');
    expect(res.reply).toContain('3 commande(s)');
    expect(res.actionWidget?.type).toBe('admin_console');
  });

  it('computes exact TSLA & SPCX shares for a EUR amount and returns share_converter widget', async () => {
    const res = await processConciergeQuery(
      'Combien d’actions TSLA ou SPCX avec 2500 € ?',
      'fr',
      guestCtx,
      '/investissement',
      'financial',
    );
    expect(res.actionWidget?.type).toBe('share_converter');
    expect(res.reply).toMatch(/2[\s\u202f]500/);
    expect(res.reply).toContain('TSLA');
    expect(res.reply).toContain('SPCX');
  });

  it('explains NASDAQ exchange mechanics, CTO vs PEA, CET hours, and Limit Orders', async () => {
    const res = await processConciergeQuery(
      'Comment passer un ordre limité sur le NASDAQ (CTO vs PEA) ?',
      'fr',
      guestCtx,
      '/investissement',
      'financial',
    );
    expect(res.reply).toContain('Compte-Titres Ordinaire');
    expect(res.reply).toContain('15h30');
    expect(res.reply).toContain('Limit');
    expect(res.actionWidget?.type).toBe('whatsapp_advisor');
  });

  it('returns detailed SpaceX financials and IPO milestones with valuation_deep_dive widget', async () => {
    const res = await processConciergeQuery(
      'Valorisation détaillée et chiffre d’affaires de SpaceX',
      'fr',
      guestCtx,
      '/investissement',
      'financial',
    );
    expect(res.actionWidget?.type).toBe('valuation_deep_dive');
    if (res.actionWidget?.type === 'valuation_deep_dive') {
      expect(res.actionWidget.symbol).toBe('SPCX');
      expect(res.actionWidget.milestones.length).toBeGreaterThan(0);
    }
    expect(res.reply).toContain('22.4');
    expect(res.reply).toContain('18.3');
  });

  it('gives precise Powerwall 3 & Megapack specs and pricing via Energy expert Sébastien Morel', async () => {
    const res = await processConciergeQuery(
      'Quelles sont les caractéristiques et tarifs du Powerwall 3 et du Megapack ?',
      'fr',
      guestCtx,
      '/recharge',
    );
    expect(res.agentName).toBe('Sébastien Morel');
    expect(res.reply).toContain('13,5 kWh');
    expect(res.reply).toMatch(/7[\s\u202f]499 €/);
    expect(res.reply).toContain('Megapack');
    expect(res.reply).toMatch(/1[\s\u202f]050[\s\u202f]000 €/);
    expect(res.recommendedPath).toBe('/recharge#energie');
  });

  it('distinguishes US NACS and France Type 2 home charging hardware cleanly', async () => {
    const res = await processConciergeQuery(
      'Quelle différence entre le Wall Connector Gen 3 et Universal Wall Connector aux États-Unis ?',
      'fr',
      guestCtx,
      '/recharge',
    );
    expect(res.agentName).toBe('Sébastien Morel');
    expect(res.reply).toContain('535 €');
    expect(res.reply).toContain('540 €');
    expect(res.reply).toContain('NACS');
    expect(res.reply).toContain('22 kW');
    expect(res.recommendedPath).toBe('/recharge#domicile');
  });

  it('explains Supercharger V4 US #1 / France #2 and B2B Marque Blanche turnkey deployment', async () => {
    const res = await processConciergeQuery(
      'Comment déployer des Superchargeurs en marque blanche pour mon hôtel ?',
      'fr',
      guestCtx,
      '/recharge',
    );
    expect(res.reply).toContain('Supercharger for Business');
    expect(res.reply).toContain('99,95 %');
    expect(res.recommendedPath).toBe('/recharge#marque-blanche');
  });

  it('summarizes Tesla US & France news digest cleanly with /actualites link', async () => {
    const res = await processConciergeQuery(
      'Quelles sont les dernières actualités Robotaxi et 80 000 Superchargeurs ?',
      'fr',
      guestCtx,
      '/',
    );
    expect(res.reply).toContain('Robotaxi');
    expect(res.reply).toContain('80 000');
    expect(res.recommendedPath).toBe('/actualites');
  });

  it('provides Roadster Pack SpaceX metrics accurately without deflecting to SPCX stock market', async () => {
    const res = await processConciergeQuery(
      'Combien coûte la Tesla Roadster avec Pack SpaceX ?',
      'fr',
      guestCtx,
      '/vehicules',
    );
    expect(res.agentName).toBe('Julien Valmont');
    expect(res.reply).toMatch(/45[\s\u202f]000 €/);
    expect(res.reply).toMatch(/230[\s\u202f]000 €/);
    expect(res.reply).toContain('0,9 s');
    expect(res.recommendedPath).toBe('/vehicules/roadster');
  });

  it('explains CCPA US, RGPD France, 15 languages across 5 continents without any technical jargon', async () => {
    const res = await processConciergeQuery(
      'Quelles sont vos mentions légales, la confidentialité et les 15 langues par continent ?',
      'fr',
      guestCtx,
      '/rgpd',
    );
    expect(res.reply).toContain('CCPA/CPRA');
    expect(res.reply).toContain('RGPD/CNIL');
    expect(res.reply).toContain('15 Langues');
    expect(res.reply).not.toMatch(/supabase|httponly|csrf|partitioned/i);
    expect(res.recommendedPath).toBe('/rgpd');
  });
});

