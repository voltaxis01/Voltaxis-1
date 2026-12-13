import { Router } from 'express';
import { z } from 'zod';
import { ACCESSORIES_CATALOG, VEHICLE_CATALOG } from '../data/catalog.ts';
import { loadSiteSettings } from '../data/siteSettings.ts';
import { getEnrichedMarketAssets } from './investment.ts';
import { getSupabaseAdminClient, isSupabaseConfigured } from '../lib/supabase.ts';
import { type AuthenticatedRequest, requireRbacRole, requireSupabaseAuth } from './auth.ts';
import type { RbacRoleCode, SystemIntegrationStatus } from '../../shared/types.ts';

export const RBAC_ROLES_CATALOG: { code: RbacRoleCode; label: string; scope: string }[] = [
  { code: 'super_admin', label: 'Super administrateur', scope: 'Accès total avec séparation des journaux d’audit' },
  { code: 'admin', label: 'Administrateur', scope: 'Gestion complète du site, commandes, paiements et marchés' },
  { code: 'tech_admin', label: 'Administrateur technique', scope: 'Paramètres système, intégrations, webhooks et santé' },
  { code: 'commercial_director', label: 'Directeur commercial', scope: 'Catalogue, prix, devis, campagnes commerciales' },
  { code: 'auto_manager', label: 'Gestionnaire automobile', scope: 'Modèles, versions, compatibilités et fiches techniques' },
  { code: 'inventory_manager', label: 'Gestionnaire des stocks', scope: 'Disponibilités réelles véhicules et accessoires' },
  { code: 'order_manager', label: 'Gestionnaire des commandes', scope: 'Cycle commande 15 étapes, validation et remboursements' },
  { code: 'accountant', label: 'Comptable', scope: 'Grand livre partie double, paiements, rapprochements' },
  { code: 'logistics_manager', label: 'Responsable logistique', scope: 'Fournisseurs, transit, douanes et livraisons' },
  { code: 'compliance_officer', label: 'Responsable conformité', scope: 'Dossiers KYC/AML, contrôles sanctions et barrières' },
  { code: 'support_manager', label: 'Responsable support', scope: 'CRM, tickets clients, WhatsApp et e-mail' },
  { code: 'financial_analyst', label: 'Analyste financier', scope: 'Données boursières TSLA & SpaceX (SPCX)' },
  { code: 'marketing_manager', label: 'Responsable marketing', scope: 'Contenus site, coordonnées contact et campagnes' },
  { code: 'read_only_auditor', label: 'Auditeur en lecture seule', scope: 'Consultation des journaux d’audit et rapports sans écriture' },
];

export async function getSystemIntegrationStatuses(): Promise<SystemIntegrationStatus[]> {
  const supabaseReady = isSupabaseConfigured();
  const geminiReady = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  const { settings } = await loadSiteSettings();
  const cryptoWalletReady = /^0x[a-fA-F0-9]{40}$/.test(settings.cryptoWalletAddress || '');
  const marketLive = Boolean(
    process.env.FINNHUB_API_KEY ||
      process.env.TWELVEDATA_API_KEY ||
      process.env.ALPHAVANTAGE_API_KEY ||
      process.env.TSLA_MARKET_DATA_API_KEY,
  );
  const secLive = Boolean(process.env.SEC_API_KEY);

  return [
    {
      moduleKey: 'supabase_db_auth',
      label: 'Supabase Auth & Base PostgreSQL',
      domain: 'IA & Auth',
      mode: supabaseReady ? 'production' : 'pending',
      details: supabaseReady
        ? 'Connecté à Supabase (Auth + PostgreSQL RLS + Paramètres site).'
        : 'En attente de configuration des secrets SUPABASE_URL et SUPABASE_ANON_KEY.',
    },
    {
      moduleKey: 'france_catalog',
      label: 'Catalogue France, Configurateur & Comparateur',
      domain: 'Commerce',
      mode: 'production',
      details: 'Référentiel France vérifié (EUR TTC, moteur de compatibilité serveur actif).',
    },
    {
      moduleKey: 'payments_crypto',
      label: 'Paiement Crypto Sécurisé MetaMask',
      domain: 'Paiements',
      mode: cryptoWalletReady ? 'production' : 'pending',
      details: cryptoWalletReady
        ? `Règlements intégraux et acomptes actifs sur ${settings.cryptoNetworkName} (idempotence et vérification on-chain).`
        : 'En attente de saisie de l’adresse crypto de réception dans la console de gestion.',
    },
    {
      moduleKey: 'my_tesla_plan',
      label: 'MY TESLA PLAN (Acquisition progressive)',
      domain: 'Acquisition',
      mode: supabaseReady ? 'production' : 'pending',
      details: 'Calculateur exact et échéanciers actifs par règlement crypto MetaMask ; distinct d’un crédit bancaire.',
    },
    {
      moduleKey: 'tsla_spcx_market_data',
      label: 'Marchés TSLA & SpaceX (NASDAQ / SEC EDGAR)',
      domain: 'Investissement',
      mode: marketLive || secLive ? 'production' : 'demonstration',
      details: marketLive || secLive
        ? `Flux actif (${marketLive ? 'cours TSLA en direct' : 'référence Supabase'}${secLive ? ' · dépôts SEC EDGAR via sec-api.io' : ''}).`
        : 'Données de référence documentaire (Décembre 2026) + orientation directe par WhatsApp et E-mail.',
    },
    {
      moduleKey: 'ai_assistants',
      label: 'Assistants IA Automobile & Analyse Marchés',
      domain: 'IA & Auth',
      mode: geminiReady ? 'production' : 'pending',
      details: geminiReady
        ? 'Connectés côté serveur sur référentiel France + TSLA/SPCX.'
        : 'En attente de GEMINI_API_KEY côté serveur.',
    },
  ];
}

const siteSettingsUpdateSchema = z.object({
  brandName: z.string().min(2).max(120),
  contactEmail: z.string().email(),
  whatsappNumber: z.string().min(6).max(32),
  whatsappPrefill: z.string().min(5).max(500),
  supportPhone: z.string().min(6).max(40),
  supportHours: z.string().min(4).max(120),
  parisOfficeNote: z.string().min(2).max(160),
  investmentHeadline: z.string().min(4).max(200),
  investmentContactNote: z.string().min(10).max(800),
  legalNotice: z.string().min(10).max(1000),
  cryptoWalletAddress: z
    .string()
    .trim()
    .refine((v) => v === '' || /^0x[a-fA-F0-9]{40}$/.test(v), 'Adresse EVM MetaMask invalide (0x + 40 caractères hexadécimaux).')
    .default(''),
  cryptoNetworkName: z.string().min(2).max(120).default('Ethereum Mainnet / Sepolia'),
  cryptoEthEurRate: z.number().positive().max(1000000).default(3200),
});

const marketAssetUpdateSchema = z.object({
  companyName: z.string().min(2).max(160),
  sectorLabel: z.string().min(2).max(160),
  referencePriceUsd: z.number().positive(),
  previousCloseUsd: z.number().positive(),
  openUsd: z.number().positive(),
  dayHighUsd: z.number().positive(),
  dayLowUsd: z.number().positive(),
  volume: z.number().int().nonnegative(),
  marketCapBillionsUsd: z.number().positive(),
  summary: z.string().min(10).max(1000),
  delayNote: z.string().min(4).max(400),
  source: z.string().min(3).max(250),
  isActive: z.boolean().default(true),
});

export function createAdminRouter(): Router {
  const router = Router();

  // Public site settings read (email, WhatsApp, copy, legal notice)
  router.get('/site-settings', async (_req, res) => {
    const { settings, persisted } = await loadSiteSettings();
    res.json({ settings, persisted });
  });

  router.get('/system/modes', async (_req, res) => {
    const modules = await getSystemIntegrationStatuses();
    res.json({
      marketCode: 'FR',
      currency: 'EUR',
      modules,
    });
  });

  // Dedicated Crypto Wallet update endpoint (allows quick save of receiving wallet + network + ETH/EUR rate)
  router.put(
    '/admin/crypto-settings',
    requireSupabaseAuth,
    requireRbacRole(['super_admin', 'admin', 'tech_admin', 'commercial_director', 'accountant']),
    async (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        cryptoWalletAddress: z
          .string()
          .trim()
          .regex(/^0x[a-fA-F0-9]{40}$/, 'Adresse crypto EVM/MetaMask invalide (format attendu : 0x suivi de 40 caractères hexadécimaux).'),
        cryptoNetworkName: z.string().trim().min(2).max(120),
        cryptoEthEurRate: z.number().positive().max(1000000),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Adresse crypto invalide.',
          details: parsed.error.flatten(),
        });
        return;
      }

      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({
          error: 'SUPABASE_SERVICE_ROLE_KEY requis côté serveur pour enregistrer l’adresse crypto.',
          code: 'SUPABASE_NOT_CONFIGURED',
        });
        return;
      }

      const { settings: current } = await loadSiteSettings();
      const { data, error } = await adminClient
        .from('site_settings')
        .upsert({
          id: 'default',
          brand_name: current.brandName,
          contact_email: current.contactEmail,
          whatsapp_number: current.whatsappNumber,
          whatsapp_prefill: current.whatsappPrefill,
          support_phone: current.supportPhone,
          support_hours: current.supportHours,
          paris_office_note: current.parisOfficeNote,
          investment_headline: current.investmentHeadline,
          investment_contact_note: current.investmentContactNote,
          legal_notice: current.legalNotice,
          crypto_wallet_address: parsed.data.cryptoWalletAddress,
          crypto_network_name: parsed.data.cryptoNetworkName,
          crypto_eth_eur_rate: parsed.data.cryptoEthEurRate,
          updated_at: new Date().toISOString(),
          updated_by: req.user!.id,
        })
        .select()
        .single();

      if (error) {
        const msg = error.message.includes('crypto_wallet_address')
          ? 'Colonnes crypto absentes dans Supabase : exécutez la migration supabase/migrations/003_crypto_payments_and_installments.sql.'
          : error.message;
        res.status(500).json({ error: msg });
        return;
      }

      await adminClient.from('audit_logs').insert({
        actor_id: req.user!.id,
        actor_role: req.user!.roles[0] ?? 'admin',
        action: 'UPDATE_CRYPTO_WALLET_SETTINGS',
        target_table: 'site_settings',
        target_id: 'default',
        details: {
          cryptoWalletAddress: parsed.data.cryptoWalletAddress,
          cryptoNetworkName: parsed.data.cryptoNetworkName,
          cryptoEthEurRate: parsed.data.cryptoEthEurRate,
        },
      });

      res.json({
        settings: {
          ...current,
          cryptoWalletAddress: parsed.data.cryptoWalletAddress,
          cryptoNetworkName: parsed.data.cryptoNetworkName,
          cryptoEthEurRate: parsed.data.cryptoEthEurRate,
        },
        row: data,
      });
    },
  );

  // Admin: update site settings (contact email, WhatsApp, legal & headings)
  router.put(
    '/admin/site-settings',
    requireSupabaseAuth,
    requireRbacRole(['super_admin', 'admin', 'tech_admin', 'commercial_director', 'marketing_manager', 'support_manager']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = siteSettingsUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Paramètres du site invalides.', details: parsed.error.flatten() });
        return;
      }

      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({
          error: 'SUPABASE_SERVICE_ROLE_KEY requis côté serveur pour modifier les paramètres du site.',
          code: 'SUPABASE_NOT_CONFIGURED',
        });
        return;
      }

      const { data, error } = await adminClient
        .from('site_settings')
        .upsert({
          id: 'default',
          brand_name: parsed.data.brandName,
          contact_email: parsed.data.contactEmail,
          whatsapp_number: parsed.data.whatsappNumber,
          whatsapp_prefill: parsed.data.whatsappPrefill,
          support_phone: parsed.data.supportPhone,
          support_hours: parsed.data.supportHours,
          paris_office_note: parsed.data.parisOfficeNote,
          investment_headline: parsed.data.investmentHeadline,
          investment_contact_note: parsed.data.investmentContactNote,
          legal_notice: parsed.data.legalNotice,
          crypto_wallet_address: parsed.data.cryptoWalletAddress,
          crypto_network_name: parsed.data.cryptoNetworkName,
          crypto_eth_eur_rate: parsed.data.cryptoEthEurRate,
          updated_at: new Date().toISOString(),
          updated_by: req.user!.id,
        })
        .select()
        .single();

      if (error) {
        const msg = error.message.includes('crypto_wallet_address')
          ? 'Colonnes crypto absentes dans Supabase : exécutez la migration supabase/migrations/003_crypto_payments_and_installments.sql.'
          : error.message;
        res.status(500).json({ error: msg });
        return;
      }

      await adminClient.from('audit_logs').insert({
        actor_id: req.user!.id,
        actor_role: req.user!.roles[0] ?? 'admin',
        action: 'UPDATE_SITE_SETTINGS',
        target_table: 'site_settings',
        target_id: 'default',
        details: {
          contactEmail: parsed.data.contactEmail,
          whatsappNumber: parsed.data.whatsappNumber,
          cryptoWalletConfigured: Boolean(parsed.data.cryptoWalletAddress),
        },
      });

      res.json({ settings: parsed.data, row: data });
    },
  );

  // Admin: update market asset metadata / reference snapshot (TSLA / SPCX)
  router.put(
    '/admin/market-assets/:symbol',
    requireSupabaseAuth,
    requireRbacRole(['super_admin', 'admin', 'tech_admin', 'financial_analyst', 'commercial_director']),
    async (req: AuthenticatedRequest, res) => {
      const symbol = String(req.params.symbol).toUpperCase();
      if (symbol !== 'TSLA' && symbol !== 'SPCX') {
        res.status(404).json({ error: 'Actif inconnu (TSLA ou SPCX uniquement).' });
        return;
      }

      const parsed = marketAssetUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Données actif invalides.', details: parsed.error.flatten() });
        return;
      }

      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({
          error: 'SUPABASE_SERVICE_ROLE_KEY requis côté serveur pour enregistrer les données marché.',
          code: 'SUPABASE_NOT_CONFIGURED',
        });
        return;
      }

      const { data, error } = await adminClient
        .from('market_assets_config')
        .upsert({
          symbol,
          company_name: parsed.data.companyName,
          exchange: 'NASDAQ',
          sector_label: parsed.data.sectorLabel,
          reference_price_usd: parsed.data.referencePriceUsd,
          previous_close_usd: parsed.data.previousCloseUsd,
          open_usd: parsed.data.openUsd,
          day_high_usd: parsed.data.dayHighUsd,
          day_low_usd: parsed.data.dayLowUsd,
          volume: parsed.data.volume,
          market_cap_billions_usd: parsed.data.marketCapBillionsUsd,
          summary: parsed.data.summary,
          delay_note: parsed.data.delayNote,
          source: parsed.data.source,
          is_active: parsed.data.isActive,
          updated_at: new Date().toISOString(),
          updated_by: req.user!.id,
        })
        .select()
        .single();

      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }

      await adminClient.from('audit_logs').insert({
        actor_id: req.user!.id,
        actor_role: req.user!.roles[0] ?? 'admin',
        action: 'UPDATE_MARKET_ASSET_CONFIG',
        target_table: 'market_assets_config',
        target_id: symbol,
        details: { referencePriceUsd: parsed.data.referencePriceUsd, isActive: parsed.data.isActive },
      });

      res.json({ asset: data });
    },
  );

  // Protected Back-office Overview
  router.get(
    '/admin/overview',
    requireSupabaseAuth,
    requireRbacRole([
      'super_admin',
      'admin',
      'tech_admin',
      'commercial_director',
      'auto_manager',
      'order_manager',
      'accountant',
      'compliance_officer',
      'support_manager',
      'financial_analyst',
      'marketing_manager',
      'read_only_auditor',
    ]),
    async (_req: AuthenticatedRequest, res) => {
      const adminClient = getSupabaseAdminClient();
      const todayIso = new Date().toISOString().slice(0, 10);

      const priceAlerts = VEHICLE_CATALOG.flatMap((v) =>
        v.variants
          .filter((vr) => vr.priceValidUntil < todayIso || vr.validationStatus !== 'verified')
          .map((vr) => ({
            modelName: v.modelName,
            variantName: vr.name,
            validationStatus: vr.validationStatus,
            validUntil: vr.priceValidUntil,
            source: vr.priceSource,
          })),
      );

      let commerceStats = { ordersCount: 0, quotesCount: 0, plansCount: 0, ticketsCount: 0 };
      let inquiryStats = { totalInquiriesCount: 0, newInquiriesCount: 0 };
      let investmentInquiries: unknown[] = [];
      let auditLogs: unknown[] = [];
      let allOrders: unknown[] = [];
      let allPayments: unknown[] = [];
      let allAcquisitionPlans: unknown[] = [];

      const [{ settings }, { assets, feedMode }, moduleStatuses] = await Promise.all([
        loadSiteSettings(),
        getEnrichedMarketAssets(),
        getSystemIntegrationStatuses(),
      ]);

      if (adminClient) {
        const [
          ordersCount,
          quotesCount,
          plansCount,
          ticketsCount,
          inqTotal,
          inqNew,
          inqRows,
          logs,
          ordersRows,
          paymentsRows,
          plansRows,
          installmentsRows,
          profilesRows,
        ] = await Promise.all([
          adminClient.from('orders').select('*', { count: 'exact', head: true }),
          adminClient.from('quotations').select('*', { count: 'exact', head: true }),
          adminClient.from('acquisition_plans').select('*', { count: 'exact', head: true }),
          adminClient.from('support_tickets').select('*', { count: 'exact', head: true }),
          adminClient.from('investment_inquiries').select('*', { count: 'exact', head: true }),
          adminClient.from('investment_inquiries').select('*', { count: 'exact', head: true }).eq('status', 'new'),
          adminClient.from('investment_inquiries').select('*').order('created_at', { ascending: false }).limit(25),
          adminClient.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(25),
          adminClient.from('orders').select('*').order('created_at', { ascending: false }).limit(40),
          adminClient.from('payments').select('*').order('created_at', { ascending: false }).limit(50),
          adminClient.from('acquisition_plans').select('*').order('created_at', { ascending: false }).limit(40),
          adminClient.from('acquisition_installments').select('*').order('sequence_number', { ascending: true }),
          adminClient.from('user_profiles').select('id, email, full_name'),
        ]);

        const profilesMap = new Map<string, { email: string; full_name: string }>();
        for (const prof of profilesRows.data ?? []) {
          profilesMap.set(prof.id, { email: prof.email, full_name: prof.full_name });
        }

        const installmentsByPlan = new Map<string, unknown[]>();
        for (const inst of installmentsRows.data ?? []) {
          const arr = installmentsByPlan.get(inst.plan_id) ?? [];
          arr.push(inst);
          installmentsByPlan.set(inst.plan_id, arr);
        }

        const paymentByOrder = new Map<string, unknown>();
        for (const pay of paymentsRows.data ?? []) {
          if (pay.order_id && !paymentByOrder.has(pay.order_id)) {
            paymentByOrder.set(pay.order_id, pay);
          }
        }

        commerceStats = {
          ordersCount: ordersCount.count ?? 0,
          quotesCount: quotesCount.count ?? 0,
          plansCount: plansCount.count ?? 0,
          ticketsCount: ticketsCount.count ?? 0,
        };
        inquiryStats = {
          totalInquiriesCount: inqTotal.count ?? 0,
          newInquiriesCount: inqNew.count ?? 0,
        };
        investmentInquiries = inqRows.data ?? [];
        auditLogs = logs.data ?? [];
        allPayments = paymentsRows.data ?? [];
        allOrders = (ordersRows.data ?? []).map((ord: { id: string; user_id: string }) => ({
          ...ord,
          clientEmail: profilesMap.get(ord.user_id)?.email ?? '',
          clientName: profilesMap.get(ord.user_id)?.full_name ?? '',
          latestPayment: paymentByOrder.get(ord.id) ?? null,
        }));
        allAcquisitionPlans = (plansRows.data ?? []).map((plan: { id: string; user_id: string }) => ({
          ...plan,
          clientEmail: profilesMap.get(plan.user_id)?.email ?? '',
          clientName: profilesMap.get(plan.user_id)?.full_name ?? '',
          installments: installmentsByPlan.get(plan.id) ?? [],
        }));
      }

      res.json({
        rolesCatalog: RBAC_ROLES_CATALOG,
        commerceStats,
        inquiryStats,
        investmentInquiries,
        allOrders,
        allPayments,
        allAcquisitionPlans,
        catalogCounts: {
          vehicleModels: VEHICLE_CATALOG.length,
          accessories: ACCESSORIES_CATALOG.length,
        },
        siteSettings: settings,
        marketAssets: assets,
        marketFeedMode: feedMode,
        priceAlerts,
        auditLogs,
        moduleStatuses,
      });
    },
  );

  // Admin: validate a single installment (or initial deposit) and recalculate plan + order status
  router.post(
    '/admin/installments/:installmentId/validate',
    requireSupabaseAuth,
    requireRbacRole(['super_admin', 'admin', 'tech_admin', 'accountant', 'order_manager', 'commercial_director']),
    async (req: AuthenticatedRequest, res) => {
      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({ error: 'SUPABASE_SERVICE_ROLE_KEY requis.', code: 'SUPABASE_NOT_CONFIGURED' });
        return;
      }

      const { data: inst, error: instErr } = await adminClient
        .from('acquisition_installments')
        .select('*')
        .eq('id', req.params.installmentId)
        .maybeSingle();

      if (instErr || !inst) {
        res.status(404).json({ error: 'Échéance introuvable.' });
        return;
      }

      const { data: plan, error: planErr } = await adminClient
        .from('acquisition_plans')
        .select('*')
        .eq('id', inst.plan_id)
        .maybeSingle();

      if (planErr || !plan) {
        res.status(404).json({ error: 'Plan MY TESLA PLAN associé introuvable.' });
        return;
      }

      if (inst.status === 'paid') {
        res.status(200).json({ alreadyValidated: true, installment: inst, plan });
        return;
      }

      const nowIso = new Date().toISOString();
      const { data: updatedInst, error: updInstErr } = await adminClient
        .from('acquisition_installments')
        .update({
          status: 'paid',
          paid_cents: inst.amount_cents,
          validated_by: req.user!.id,
          validated_at: nowIso,
        })
        .eq('id', inst.id)
        .select()
        .single();

      if (updInstErr) {
        res.status(500).json({ error: updInstErr.message });
        return;
      }

      if (inst.payment_id) {
        await adminClient
          .from('payments')
          .update({
            status: 'confirmed',
            webhook_verified: true,
            validated_by: req.user!.id,
            validated_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', inst.payment_id);
      }

      const { data: paidInstallments } = await adminClient
        .from('acquisition_installments')
        .select('paid_cents')
        .eq('plan_id', plan.id)
        .eq('status', 'paid');

      const newPaidTotalCents = (paidInstallments ?? []).reduce(
        (acc: number, row: { paid_cents: number }) => acc + Number(row.paid_cents || 0),
        0,
      );
      const isCompleted = newPaidTotalCents >= Number(plan.contract_price_cents);
      const newPlanStatus = isCompleted ? 'completed' : 'active';

      const { data: updatedPlan, error: updPlanErr } = await adminClient
        .from('acquisition_plans')
        .update({
          paid_total_cents: newPaidTotalCents,
          status: newPlanStatus,
        })
        .eq('id', plan.id)
        .select()
        .single();

      if (updPlanErr) {
        res.status(500).json({ error: updPlanErr.message });
        return;
      }

      if (plan.order_id) {
        await adminClient
          .from('orders')
          .update({
            paid_cents: newPaidTotalCents,
            status: isCompleted ? 'payment_confirmed' : 'in_validation',
            updated_at: nowIso,
          })
          .eq('id', plan.order_id);

        await adminClient.from('order_status_history').insert({
          order_id: plan.order_id,
          previous_status: 'in_validation',
          new_status: isCompleted ? 'payment_confirmed' : 'in_validation',
          changed_by: req.user!.id,
          reason: `Versement confirmé : ${inst.installment_label} (${(inst.amount_cents / 100).toFixed(2)} €)`,
        });
      }

      await adminClient.from('commercial_ledger_entries').insert({
        transaction_ref: inst.tx_hash || `MTP-${inst.id.slice(0, 8)}`,
        account_bucket: 'acquisition_plan_escrow',
        entry_side: 'credit',
        amount_cents: inst.amount_cents,
        currency: 'EUR',
        source_table: 'acquisition_installments',
        source_id: inst.id,
      });

      await adminClient.from('audit_logs').insert({
        actor_id: req.user!.id,
        actor_role: req.user!.roles[0] ?? 'admin',
        action: 'VALIDATE_ACQUISITION_INSTALLMENT',
        target_table: 'acquisition_installments',
        target_id: inst.id,
        details: {
          planId: plan.id,
          planNumber: plan.plan_number,
          installmentLabel: inst.installment_label,
          amountCents: inst.amount_cents,
          newPlanStatus,
        },
      });

      res.json({ installment: updatedInst, plan: updatedPlan });
    },
  );

  // Admin: validate full MetaMask crypto payment on an order and advance workflow stage
  router.post(
    '/admin/orders/:orderId/validate-crypto',
    requireSupabaseAuth,
    requireRbacRole(['super_admin', 'admin', 'tech_admin', 'accountant', 'order_manager', 'commercial_director']),
    async (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        nextStatus: z
          .enum([
            'payment_confirmed',
            'confirmed',
            'sourcing',
            'in_transit',
            'preparing',
            'ready_for_delivery',
            'delivered',
          ])
          .default('payment_confirmed'),
        note: z.string().max(300).optional(),
      });
      const parsed = schema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Statut cible invalide.' });
        return;
      }

      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({ error: 'SUPABASE_SERVICE_ROLE_KEY requis.', code: 'SUPABASE_NOT_CONFIGURED' });
        return;
      }

      const { data: order, error: orderErr } = await adminClient
        .from('orders')
        .select('*')
        .eq('id', req.params.orderId)
        .maybeSingle();

      if (orderErr || !order) {
        res.status(404).json({ error: 'Commande introuvable.' });
        return;
      }

      const nowIso = new Date().toISOString();
      await adminClient
        .from('payments')
        .update({
          status: 'confirmed',
          webhook_verified: true,
          validated_by: req.user!.id,
          validated_at: nowIso,
          updated_at: nowIso,
        })
        .eq('order_id', order.id);

      const { data: updatedOrder, error: updErr } = await adminClient
        .from('orders')
        .update({
          paid_cents: order.total_cents,
          status: parsed.data.nextStatus,
          updated_at: nowIso,
        })
        .eq('id', order.id)
        .select()
        .single();

      if (updErr) {
        res.status(500).json({ error: updErr.message });
        return;
      }

      await adminClient.from('order_status_history').insert({
        order_id: order.id,
        previous_status: order.status,
        new_status: parsed.data.nextStatus,
        changed_by: req.user!.id,
        reason:
          parsed.data.note?.trim() ||
          `Paiement crypto MetaMask vérifié et confirmé · Passage à l’étape ${parsed.data.nextStatus}`,
      });

      await adminClient.from('commercial_ledger_entries').insert({
        transaction_ref: order.order_number,
        account_bucket: 'commercial_revenue',
        entry_side: 'credit',
        amount_cents: order.total_cents,
        currency: 'EUR',
        source_table: 'orders',
        source_id: order.id,
      });

      await adminClient.from('audit_logs').insert({
        actor_id: req.user!.id,
        actor_role: req.user!.roles[0] ?? 'admin',
        action: 'VALIDATE_CRYPTO_ORDER',
        target_table: 'orders',
        target_id: order.id,
        details: { orderNumber: order.order_number, nextStatus: parsed.data.nextStatus },
      });

      res.json({ order: updatedOrder });
    },
  );

  // ============================================================================
  // SUPER ADMIN ONLY: EXCLUSIVE USER ROLE & PERMISSION ASSIGNMENT
  // ============================================================================

  router.get(
    '/admin/rbac/users',
    requireSupabaseAuth,
    requireRbacRole(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      if (!req.user?.roles.includes('super_admin')) {
        res.status(403).json({
          error: 'Seul le Super Administrateur est autorisé à gérer les rôles et attributions.',
        });
        return;
      }

      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({ error: 'SUPABASE_SERVICE_ROLE_KEY requis.' });
        return;
      }

      const [profilesRes, userRolesRes, authListRes] = await Promise.all([
        adminClient.from('user_profiles').select('id, email, full_name, residence_country, created_at'),
        adminClient.from('user_roles').select('user_id, role_code'),
        adminClient.auth.admin.listUsers({ perPage: 200 }),
      ]);

      const rolesByUser = new Map<string, RbacRoleCode[]>();
      for (const row of userRolesRes.data ?? []) {
        const list = rolesByUser.get(row.user_id) ?? [];
        list.push(row.role_code as RbacRoleCode);
        rolesByUser.set(row.user_id, list);
      }

      const profilesById = new Map<
        string,
        { email: string; full_name: string; residence_country: string; created_at: string }
      >();
      for (const p of profilesRes.data ?? []) {
        profilesById.set(p.id, p);
      }

      const authUsers = authListRes.data?.users ?? [];
      const seenIds = new Set<string>();
      const users = authUsers.map((u) => {
        seenIds.add(u.id);
        const prof = profilesById.get(u.id);
        return {
          id: u.id,
          email: u.email ?? prof?.email ?? '',
          fullName: prof?.full_name || String((u.user_metadata as Record<string, unknown>)?.full_name ?? ''),
          residenceCountry: prof?.residence_country || 'FR',
          roles: rolesByUser.get(u.id) ?? [],
          createdAt: u.created_at ?? prof?.created_at ?? null,
        };
      });

      for (const p of profilesRes.data ?? []) {
        if (!seenIds.has(p.id)) {
          users.push({
            id: p.id,
            email: p.email,
            fullName: p.full_name,
            residenceCountry: p.residence_country,
            roles: rolesByUser.get(p.id) ?? [],
            createdAt: p.created_at,
          });
        }
      }

      res.json({ users, rolesCatalog: RBAC_ROLES_CATALOG });
    },
  );

  router.put(
    '/admin/rbac/users/:userId/roles',
    requireSupabaseAuth,
    requireRbacRole(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      if (!req.user?.roles.includes('super_admin')) {
        res.status(403).json({
          error: 'Seul le Super Administrateur est autorisé à attribuer ou modifier des rôles.',
        });
        return;
      }

      const validRoleCodes = new Set(RBAC_ROLES_CATALOG.map((r) => r.code));
      const schema = z.object({
        roleCodes: z
          .array(z.string())
          .refine((codes) => codes.every((c) => validRoleCodes.has(c as RbacRoleCode)), 'Code rôle RBAC inconnu.'),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Liste de rôles invalide.' });
        return;
      }

      const targetUserId = req.params.userId;
      const uniqueRoles = Array.from(new Set(parsed.data.roleCodes)) as RbacRoleCode[];

      // Prevent Super Admin from accidentally locking themselves out of super_admin
      if (targetUserId === req.user!.id && !uniqueRoles.includes('super_admin')) {
        res.status(400).json({
          error: 'Vous ne pouvez pas retirer votre propre rôle Super Administrateur.',
        });
        return;
      }

      const adminClient = getSupabaseAdminClient();
      if (!adminClient) {
        res.status(503).json({ error: 'SUPABASE_SERVICE_ROLE_KEY requis.' });
        return;
      }

      const { error: delErr } = await adminClient.from('user_roles').delete().eq('user_id', targetUserId);
      if (delErr) {
        res.status(500).json({ error: delErr.message });
        return;
      }

      if (uniqueRoles.length > 0) {
        const rows = uniqueRoles.map((code) => ({
          user_id: targetUserId,
          role_code: code,
          assigned_by: req.user!.id,
        }));
        const { error: insErr } = await adminClient.from('user_roles').insert(rows);
        if (insErr) {
          res.status(500).json({ error: insErr.message });
          return;
        }
      }

      await adminClient.from('audit_logs').insert({
        actor_id: req.user!.id,
        actor_role: 'super_admin',
        action: 'UPDATE_USER_RBAC_ROLES',
        target_table: 'user_roles',
        target_id: targetUserId,
        details: { assignedRoles: uniqueRoles },
      });

      res.json({ userId: targetUserId, roles: uniqueRoles });
    },
  );

  return router;
}
