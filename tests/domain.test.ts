import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { ACCESSORIES_CATALOG, VEHICLE_CATALOG, validateAndComputeConfiguration } from '../server/data/catalog.ts';
import { calculateAcquisitionPlan, calculateImportCostEstimate } from '../server/domains/acquisition.ts';
import { loadSiteSettings } from '../server/data/siteSettings.ts';
import { getEnrichedMarketAssets } from '../server/domains/investment.ts';
import { estimateEthFromEurCents } from '../src/utils/metamask.ts';

describe('Configurator compatibility & quote calculation', () => {
  it('computes valid France TTC quote in exact integer cents for Model 3 Highland', () => {
    const res = validateAndComputeConfiguration({
      modelId: 'model-3',
      variantId: 'm3-rwd',
      colorId: 'pearl-white',
      wheelId: 'photon-18',
      interiorId: 'all-black',
      optionIds: [],
      accessoryIds: ['acc-wall-connector'],
      marketCode: 'FR',
      displayCurrency: 'EUR',
    });

    expect(res.valid).toBe(true);
    expect(res.quote).not.toBeNull();
    expect(res.quote!.totalEurCents).toBe(3699000 + 53500 + 98000);
    expect(res.quote!.vatIncludedCents).toBe(Math.round(res.quote!.totalEurCents / 6));
  });

  it('rejects non-commercialisable Cybertruck in France', () => {
    const res = validateAndComputeConfiguration({
      modelId: 'cybertruck',
      variantId: 'ct-awd',
      colorId: 'pearl-white',
      wheelId: 'photon-18',
      interiorId: 'all-black',
      optionIds: [],
      accessoryIds: [],
      marketCode: 'FR',
      displayCurrency: 'EUR',
    });

    expect(res.valid).toBe(false);
    expect(res.quote).toBeNull();
    expect(res.errors[0]).toContain('pas commercialisable');
  });

  it('rejects incompatible Model S Arachnid wheels on Model 3', () => {
    const res = validateAndComputeConfiguration({
      modelId: 'model-3',
      variantId: 'm3-rwd',
      colorId: 'pearl-white',
      wheelId: 'arachnid-21',
      interiorId: 'all-black',
      optionIds: [],
      accessoryIds: [],
      marketCode: 'FR',
      displayCurrency: 'EUR',
    });

    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('Jantes'))).toBe(true);
  });
});

describe('MY TESLA PLAN exact integer cents calculation', () => {
  it('ensures initial deposit + sum(installments) equals exact vehicle price and isBankCredit is false', () => {
    const plan = calculateAcquisitionPlan({
      vehiclePriceEurCents: 4499000,
      depositPct: 20,
      installmentsCount: 23,
      frequency: 'monthly',
      displayCurrency: 'EUR',
    });

    expect(plan.isBankCredit).toBe(false);
    const sumInstallments = plan.schedule.reduce((sum, s) => sum + s.amountCents, 0);
    expect(plan.initialDepositCents + sumInstallments).toBe(plan.vehiclePriceCents);
    expect(plan.schedule[plan.schedule.length - 1].remainingCents).toBe(0);
  });
});

describe('International import cost estimator', () => {
  it('calculates zero customs duty and zero extra VAT for intra-EU to FR', () => {
    const est = calculateImportCostEstimate({
      vehiclePriceEurCents: 3999000,
      destinationCountry: 'FR',
      originRegion: 'EU',
    });

    expect(est.isDefinitive).toBe(true);
    const customs = est.items.find((i) => i.label.includes('douane'));
    expect(customs?.amountCents).toBe(0);
    expect(est.totalEstimatedCents).toBeGreaterThan(3999000);
  });

  it('applies customs duties and local VAT for US to BJ import', () => {
    const est = calculateImportCostEstimate({
      vehiclePriceEurCents: 3999000,
      destinationCountry: 'BJ',
      originRegion: 'US',
    });

    expect(est.isDefinitive).toBe(false);
    const customs = est.items.find((i) => i.label.includes('douane'));
    expect(customs?.amountCents).toBeGreaterThan(0);
    expect(est.totalEstimatedCents).toBeGreaterThan(3999000 * 1.3);
  });
});

describe('Dual Market Assets (TSLA & SpaceX SPCX) and Site Settings', () => {
  it('returns both TSLA and SPCX snapshots with historical curves and valuation milestones', async () => {
    const { assets } = await getEnrichedMarketAssets();
    const symbols = assets.map((a) => a.symbol);
    expect(symbols).toContain('TSLA');
    expect(symbols).toContain('SPCX');
    const spcx = assets.find((a) => a.symbol === 'SPCX')!;
    expect(spcx.series['1M'].length).toBeGreaterThan(0);
    expect(spcx.valuationMilestones?.length).toBeGreaterThanOrEqual(4);
  });

  it('provides fallback site settings with valid email, WhatsApp number, and crypto config', async () => {
    const { settings } = await loadSiteSettings();
    expect(settings.contactEmail).toContain('@');
    expect(settings.whatsappNumber.length).toBeGreaterThan(5);
    expect(settings.cryptoEthEurRate).toBeGreaterThan(0);
    expect(settings.cryptoNetworkName.length).toBeGreaterThan(3);
  });
});

describe('Catalog image completeness & MetaMask Wei conversion', () => {
  it('verifies every vehicle and accessory (and all gallery images) resolve to real files on disk', () => {
    expect(VEHICLE_CATALOG.length).toBeGreaterThanOrEqual(8);
    expect(ACCESSORIES_CATALOG.length).toBeGreaterThanOrEqual(16);

    const resolveAsset = (url: string) => {
      const rel = url.replace(/^\//, '');
      const rootPath = path.resolve(process.cwd(), rel);
      const publicPath = path.resolve(process.cwd(), 'public', rel);
      return fs.existsSync(rootPath) || fs.existsSync(publicPath);
    };

    for (const v of VEHICLE_CATALOG) {
      expect(v.imageUrl).toBeTruthy();
      expect(resolveAsset(v.imageUrl)).toBe(true);
      for (const gUrl of v.galleryUrls ?? []) {
        expect(resolveAsset(gUrl)).toBe(true);
      }
    }

    for (const a of ACCESSORIES_CATALOG) {
      expect(a.imageUrl).toBeTruthy();
      expect(resolveAsset(a.imageUrl!)).toBe(true);
      for (const gUrl of a.galleryUrls ?? []) {
        expect(resolveAsset(gUrl)).toBe(true);
      }
    }
  });

  it('converts EUR cents to exact hex Wei and 6-decimal ETH string cleanly', () => {
    const { ethAmountStr, weiHex } = estimateEthFromEurCents(320000, 3200);
    expect(ethAmountStr).toBe('1.000000');
    expect(weiHex).toBe('0xde0b6b3a7640000');
  });
});

import { convertEurCents, formatMoneyCents } from '../src/utils/format.ts';
import { translate } from '../src/utils/i18n.ts';

describe('Automatic multi-currency & multi-language formatting', () => {
  it('converts EUR prices across EUR, USD, GBP, CHF, CAD, and XOF cleanly', () => {
    expect(convertEurCents(10000, 'EUR')).toBe(10000);
    expect(convertEurCents(10000, 'USD')).toBe(10800);
    expect(convertEurCents(10000, 'GBP')).toBe(8500);
    expect(convertEurCents(10000, 'CHF')).toBe(9400);
    expect(convertEurCents(10000, 'CAD')).toBe(15100);
    expect(convertEurCents(10000, 'XOF')).toBe(6559570);
    expect(formatMoneyCents(10000, 'USD', 'en')).toContain('$');
    expect(formatMoneyCents(6559570, 'XOF', 'fr')).toContain('FCFA');
  });

  it('resolves translations across FR, EN, ES, and DE', () => {
    expect(translate('fr', 'nav.vehicles')).toBe('Véhicules');
    expect(translate('en', 'nav.vehicles')).toBe('Vehicles');
    expect(translate('es', 'nav.vehicles')).toBe('Vehículos');
    expect(translate('de', 'nav.vehicles')).toBe('Fahrzeuge');
  });
});

import { CONTINENT_LANGUAGES, SUPPORTED_LANGUAGES } from '../src/utils/i18n.ts';
import { detectAbusiveMessage, detectTextLanguage } from '../server/domains/ai.ts';
import { RBAC_ROLES_CATALOG } from '../server/domains/admin.ts';

describe('AI Concierge Guard & 15 Continental Languages Detection', () => {
  it('provides 3 distinct languages for each of the 5 inhabited continents (15 total)', () => {
    expect(CONTINENT_LANGUAGES).toHaveLength(5);
    for (const c of CONTINENT_LANGUAGES) {
      expect(c.languages).toHaveLength(3);
    }
    expect(SUPPORTED_LANGUAGES).toHaveLength(15);
    const uniqueCodes = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));
    expect(uniqueCodes.size).toBe(15);
    expect(translate('pt', 'nav.vehicles')).toBe('Veículos');
    expect(translate('it', 'nav.vehicles')).toBe('Veicoli');
    expect(translate('ar', 'nav.vehicles')).toBe('السيارات');
    expect(translate('ja', 'nav.vehicles')).toBe('車両');
    expect(translate('mi', 'nav.vehicles')).toBe('Waka');
  });

  it('detects insults across French, English, Spanish, and German without false positives on polite requests', () => {
    expect(detectAbusiveMessage('Espèce d’imbécile')).toBe(true);
    expect(detectAbusiveMessage('You stupid idiot')).toBe(true);
    expect(detectAbusiveMessage('Eres un idiota')).toBe(true);
    expect(detectAbusiveMessage('Du Dummkopf')).toBe(true);

    expect(detectAbusiveMessage('Bonjour, pouvez-vous m’expliquer le fonctionnement du plan d’acompte ?')).toBe(false);
    expect(detectAbusiveMessage('What is the current stock price of TSLA on NASDAQ?')).toBe(false);
    expect(detectAbusiveMessage('¿Cómo puedo pagar con MetaMask de forma segura?')).toBe(false);
    expect(detectAbusiveMessage('Guten Tag, welche Reichweite hat das Model Y Long Range?')).toBe(false);
  });

  it('detects user language correctly across continental languages', () => {
    expect(detectTextLanguage('Bonjour, je souhaite configurer une Model 3.')).toBe('fr');
    expect(detectTextLanguage('Hello, what is the price of the Cybertruck?')).toBe('en');
    expect(detectTextLanguage('Hola, ¿cómo puedo contactar con un asesor?')).toBe('es');
    expect(detectTextLanguage('Hallo, wie kann ich Aktien von Tesla kaufen?')).toBe('de');
    expect(detectTextLanguage('Olá, quero saber o preço do Wall Connector.')).toBe('pt');
    expect(detectTextLanguage('Buongiorno, vorrei vedere il prezzo della ricarica.')).toBe('it');
    expect(detectTextLanguage('مرحبا أريد معرفة سعر Powerwall 3')).toBe('ar');
    expect(detectTextLanguage('こんにちは、Model Yの価格を教えてください')).toBe('ja');
    expect(detectTextLanguage('Kia ora, tell me about Model Y Juniper')).toBe('mi');
  });
});

describe('Legal & Cookie UI jargon-free verification', () => {
  it('verifies LegalPage and CookieConsent contain zero technical jargon', () => {
    const legalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/LegalPage.tsx'), 'utf8');
    const cookieSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CookieConsent.tsx'), 'utf8');
    for (const term of ['Supabase', 'HttpOnly', 'CSRF', 'Partitioned', 'TLS', 'non-custodial', 'Blockchain']) {
      expect(legalSrc).not.toContain(term);
      expect(cookieSrc).not.toContain(term);
    }
  });
});

describe('RBAC Roles Catalog & Super Admin Exclusivity', () => {
  it('contains both super_admin and admin roles with valid scopes', () => {
    const codes = RBAC_ROLES_CATALOG.map((r) => r.code);
    expect(codes).toContain('super_admin');
    expect(codes).toContain('admin');
    expect(codes.length).toBeGreaterThanOrEqual(14);

    const superAdmin = RBAC_ROLES_CATALOG.find((r) => r.code === 'super_admin');
    expect(superAdmin?.scope).toContain('audit');
    const admin = RBAC_ROLES_CATALOG.find((r) => r.code === 'admin');
    expect(admin?.scope).toContain('site');
  });
});

describe('Authentication gating on cart & payment modes', () => {
  it('enforces user session checks in PlatformContext, Configurator, Acquisition, and OrderCheckout', () => {
    const ctxSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/context/PlatformContext.tsx'), 'utf8');
    const orderSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/OrderCheckoutPage.tsx'), 'utf8');
    const acqSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/AcquisitionPage.tsx'), 'utf8');
    const cfgSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/ConfiguratorPage.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

    expect(ctxSrc).toContain('requireAuthForAction');
    expect(ctxSrc).toContain('if (v !== null && !user)');
    expect(ctxSrc).toContain('if (!user) {\n        requireAuthForAction');
    expect(orderSrc).toContain('!user ?');
    expect(orderSrc).toContain('/compte?redirect=/commande');
    expect(acqSrc).toContain('{user && tab === \'plan\' && (');
    expect(acqSrc).toContain('{user && tab === \'financing\' && (');
    expect(acqSrc).toContain('/compte?redirect=/acquisition');
    expect(cfgSrc).toContain('requireAuthForAction(');
    expect(appSrc).toContain('path="/connexion"');
  });
});



