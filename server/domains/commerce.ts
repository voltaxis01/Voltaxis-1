import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  ACCESSORIES_CATALOG,
  ACCESSORY_CATEGORIES,
  CURRENCY_RATES_FROM_EUR,
  VEHICLE_CATALOG,
  VEHICLE_COLORS,
  VEHICLE_INTERIORS,
  VEHICLE_OPTIONS,
  VEHICLE_WHEELS,
  validateAndComputeConfiguration,
} from '../data/catalog.ts';
import { calculateAcquisitionPlan, calculateImportCostEstimate } from './acquisition.ts';
import { type AuthenticatedRequest, requireSupabaseAuth } from './auth.ts';
import { getSupabaseAdminClient, getSupabaseClientWithToken, isSupabaseConfigured } from '../lib/supabase.ts';

const configSchema = z.object({
  modelId: z.string().min(1),
  variantId: z.string().min(1),
  colorId: z.string().min(1),
  wheelId: z.string().min(1),
  interiorId: z.string().min(1),
  optionIds: z.array(z.string()).default([]),
  accessoryIds: z.array(z.string()).default([]),
  marketCode: z.enum(['FR', 'US', 'BJ']).default('FR'),
  displayCurrency: z.enum(['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'XOF']).default('EUR'),
});

const txHashSchema = z.string().regex(/^0x[a-fA-F0-9]{64}$/, 'Hash de transaction MetaMask invalide.');
const walletAddressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/, 'Adresse wallet EVM invalide.');

const orderCreateSchema = z.object({
  orderType: z.enum(['vehicle', 'accessories', 'mixed']),
  configuration: configSchema.optional(),
  accessoryItems: z
    .array(
      z.object({
        accessoryId: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .default([]),
  acceptedContract: z.literal(true),
  idempotencyKey: z.string().min(8).max(128),
  paymentProvider: z.enum(['metamask_eth', 'metamask_usdc']).default('metamask_eth'),
  txHash: txHashSchema,
  walletAddress: walletAddressSchema,
  networkChainId: z.string().max(40).optional(),
  cryptoAmount: z.string().max(64).optional(),
  tokenSymbol: z.string().max(16).optional(),
});

const acquisitionPlanCreateSchema = z.object({
  vehicleSlug: z.string().min(1),
  vehicleLabel: z.string().min(2).max(160),
  vehiclePriceEurCents: z.number().int().positive(),
  depositPct: z.number().min(10).max(80),
  installmentsCount: z.number().int().min(3).max(48),
  frequency: z.enum(['monthly', 'biweekly', 'weekly']).default('monthly'),
  acceptedContract: z.literal(true),
  idempotencyKey: z.string().min(8).max(128),
  txHash: txHashSchema,
  walletAddress: walletAddressSchema,
  networkChainId: z.string().max(40).optional(),
  cryptoAmount: z.string().max(64).optional(),
  tokenSymbol: z.string().max(16).default('ETH'),
});

const installmentCryptoPaySchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
  txHash: txHashSchema,
  walletAddress: walletAddressSchema,
  networkChainId: z.string().max(40).optional(),
  cryptoAmount: z.string().max(64).optional(),
  tokenSymbol: z.string().max(16).default('ETH'),
});

const planPreviewSchema = z.object({
  vehiclePriceEurCents: z.number().int().positive(),
  depositPct: z.number().min(10).max(80),
  installmentsCount: z.number().int().min(3).max(48),
  frequency: z.enum(['monthly', 'biweekly', 'weekly']).default('monthly'),
  displayCurrency: z.enum(['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'XOF']).default('EUR'),
});

const importEstimateSchema = z.object({
  vehiclePriceEurCents: z.number().int().positive(),
  destinationCountry: z.enum(['FR', 'US', 'BJ']).default('FR'),
  originRegion: z.enum(['EU', 'US']).default('EU'),
});

export function createCommerceRouter(): Router {
  const router = Router();

  router.get('/vehicles', (req, res) => {
    const condition = typeof req.query.condition === 'string' ? req.query.condition : undefined;
    const list = condition
      ? VEHICLE_CATALOG.filter((v) => v.condition === condition)
      : VEHICLE_CATALOG;
    res.json({
      marketCode: 'FR',
      currency: 'EUR',
      rates: CURRENCY_RATES_FROM_EUR,
      vehicles: list,
    });
  });

  router.get('/vehicles/:slug', (req, res) => {
    const vehicle = VEHICLE_CATALOG.find((v) => v.slug === req.params.slug || v.id === req.params.slug);
    if (!vehicle) {
      res.status(404).json({ error: 'Véhicule non trouvé.' });
      return;
    }
    const compatibleAccessories = ACCESSORIES_CATALOG.filter(
      (a) => a.compatibleModelIds.includes(vehicle.id) && a.compatibleYears.includes(vehicle.year),
    );
    res.json({ vehicle, compatibleAccessories });
  });

  router.get('/configurator/options', (_req, res) => {
    res.json({
      models: VEHICLE_CATALOG.filter((m) => m.commercialStatus !== 'unavailable' && m.commercialStatus !== 'retired'),
      colors: VEHICLE_COLORS,
      wheels: VEHICLE_WHEELS,
      interiors: VEHICLE_INTERIORS,
      options: VEHICLE_OPTIONS,
      accessories: ACCESSORIES_CATALOG,
      rates: CURRENCY_RATES_FROM_EUR,
    });
  });

  router.get('/accessories', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const modelId = typeof req.query.modelId === 'string' ? req.query.modelId : undefined;
    const year = typeof req.query.year === 'string' ? Number(req.query.year) : undefined;
    const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : undefined;

    let items = ACCESSORIES_CATALOG;
    if (category && category !== 'all') {
      items = items.filter((i) => i.category === category);
    }
    if (modelId && modelId !== 'all') {
      items = items.filter((i) => i.compatibleModelIds.includes(modelId));
    }
    if (year && !Number.isNaN(year)) {
      items = items.filter((i) => i.compatibleYears.includes(year));
    }
    if (search) {
      items = items.filter(
        (i) =>
          i.name.toLowerCase().includes(search) ||
          i.description.toLowerCase().includes(search) ||
          i.sku.toLowerCase().includes(search),
      );
    }

    res.json({
      categories: ACCESSORY_CATEGORIES,
      accessories: items,
    });
  });

  router.post('/quotes/validate', (req, res) => {
    const parsed = configSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Configuration invalide.', details: parsed.error.flatten() });
      return;
    }
    const result = validateAndComputeConfiguration(parsed.data);
    if (!result.valid || !result.quote) {
      res.status(422).json({ error: result.errors.join(' '), errors: result.errors });
      return;
    }
    res.json({ quote: result.quote });
  });

  router.post('/acquisition-plans/simulate', (req, res) => {
    const parsed = planPreviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Paramètres de plan invalides.', details: parsed.error.flatten() });
      return;
    }
    res.json({ plan: calculateAcquisitionPlan(parsed.data) });
  });

  router.post('/logistics/import-estimate', (req, res) => {
    const parsed = importEstimateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Paramètres d’estimation invalides.' });
      return;
    }
    res.json({ estimate: calculateImportCostEstimate(parsed.data) });
  });

  // Persisted Supabase routes: save configuration, create order & sandbox payment intent
  router.post('/configurations', requireSupabaseAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = configSchema.extend({ label: z.string().min(2).max(80) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Configuration invalide.' });
      return;
    }
    const validated = validateAndComputeConfiguration(parsed.data);
    if (!validated.valid || !validated.quote) {
      res.status(422).json({ error: validated.errors.join(' ') });
      return;
    }

    const client = getSupabaseAdminClient() ?? getSupabaseClientWithToken(req.user!.accessToken);
    if (!client) {
      res.status(503).json({ error: 'Supabase non configuré.', code: 'SUPABASE_NOT_CONFIGURED' });
      return;
    }

    const { data, error } = await client
      .from('vehicle_configurations')
      .insert({
        user_id: req.user!.id,
        label: parsed.data.label,
        model_id: parsed.data.modelId,
        variant_id: parsed.data.variantId,
        color_id: parsed.data.colorId,
        wheel_id: parsed.data.wheelId,
        interior_id: parsed.data.interiorId,
        option_ids: parsed.data.optionIds,
        accessory_ids: parsed.data.accessoryIds,
        market_code: parsed.data.marketCode,
        currency: 'EUR',
        total_price_cents: validated.quote.totalEurCents,
        snapshot_json: validated.quote,
      })
      .select()
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.status(201).json({ configuration: data, quote: validated.quote });
  });

  router.get('/account/commerce', requireSupabaseAuth, async (req: AuthenticatedRequest, res) => {
    const client = getSupabaseAdminClient() ?? getSupabaseClientWithToken(req.user!.accessToken);
    if (!client) {
      res.status(503).json({ error: 'Supabase non configuré.', code: 'SUPABASE_NOT_CONFIGURED' });
      return;
    }

    const [configsRes, ordersRes, plansRes, ticketsRes, paymentsRes] = await Promise.all([
      client.from('vehicle_configurations').select('*').eq('user_id', req.user!.id).order('created_at', { ascending: false }),
      client.from('orders').select('*').eq('user_id', req.user!.id).order('created_at', { ascending: false }),
      client.from('acquisition_plans').select('*').eq('user_id', req.user!.id).order('created_at', { ascending: false }),
      client.from('support_tickets').select('*').eq('user_id', req.user!.id).order('created_at', { ascending: false }),
      client.from('payments').select('*').eq('user_id', req.user!.id).order('created_at', { ascending: false }),
    ]);

    const plans = plansRes.data ?? [];
    const orders = ordersRes.data ?? [];
    const planIds = plans.map((p: { id: string }) => p.id);
    const orderIds = orders.map((o: { id: string }) => o.id);

    const [installmentsRes, historyRes] = await Promise.all([
      planIds.length > 0
        ? client
            .from('acquisition_installments')
            .select('*')
            .in('plan_id', planIds)
            .order('sequence_number', { ascending: true })
        : Promise.resolve({ data: [] }),
      orderIds.length > 0
        ? client
            .from('order_status_history')
            .select('*')
            .in('order_id', orderIds)
            .order('created_at', { ascending: true })
        : Promise.resolve({ data: [] }),
    ]);

    const installmentsByPlan = new Map<string, unknown[]>();
    for (const inst of installmentsRes.data ?? []) {
      const list = installmentsByPlan.get(inst.plan_id) ?? [];
      list.push(inst);
      installmentsByPlan.set(inst.plan_id, list);
    }

    const historyByOrder = new Map<string, unknown[]>();
    for (const item of historyRes.data ?? []) {
      const list = historyByOrder.get(item.order_id) ?? [];
      list.push(item);
      historyByOrder.set(item.order_id, list);
    }

    res.json({
      configurations: configsRes.data ?? [],
      orders: orders.map((o: { id: string }) => ({
        ...o,
        history: historyByOrder.get(o.id) ?? [],
      })),
      acquisitionPlans: plans.map((p: { id: string }) => ({
        ...p,
        installments: installmentsByPlan.get(p.id) ?? [],
      })),
      payments: paymentsRes.data ?? [],
      tickets: ticketsRes.data ?? [],
    });
  });

  router.post('/orders', requireSupabaseAuth, async (req: AuthenticatedRequest, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ error: 'Supabase requis pour enregistrer une commande.', code: 'SUPABASE_NOT_CONFIGURED' });
      return;
    }

    const parsed = orderCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données de commande invalides.', details: parsed.error.flatten() });
      return;
    }

    const isMetaMask = parsed.data.paymentProvider.startsWith('metamask');
    if (isMetaMask && (!parsed.data.txHash || !parsed.data.walletAddress)) {
      res.status(400).json({
        error: 'Signature MetaMask requise : txHash et adresse wallet nécessaires pour enregistrer le paiement crypto.',
      });
      return;
    }

    const client = getSupabaseAdminClient() ?? getSupabaseClientWithToken(req.user!.accessToken);
    if (!client) {
      res.status(503).json({ error: 'Client Supabase indisponible.' });
      return;
    }

    const { data: existingPayment } = await client
      .from('payments')
      .select('*, orders(*)')
      .eq('idempotency_key', parsed.data.idempotencyKey)
      .maybeSingle();

    if (existingPayment) {
      res.status(200).json({
        idempotentReplay: true,
        order: existingPayment.orders,
        payment: existingPayment,
      });
      return;
    }

    let totalCents = 0;
    const snapshotItems: Record<string, unknown> = {};

    if (parsed.data.configuration) {
      const validated = validateAndComputeConfiguration(parsed.data.configuration);
      if (!validated.valid || !validated.quote) {
        res.status(422).json({ error: validated.errors.join(' ') });
        return;
      }
      totalCents += validated.quote.totalEurCents;
      snapshotItems.vehicleQuote = validated.quote;
    }

    const accessoryLines = [];
    for (const line of parsed.data.accessoryItems) {
      const acc = ACCESSORIES_CATALOG.find((a) => a.id === line.accessoryId);
      if (!acc) {
        res.status(422).json({ error: `Accessoire introuvable : ${line.accessoryId}` });
        return;
      }
      if (acc.stockCount < line.quantity) {
        res.status(422).json({ error: `Stock insuffisant pour ${acc.name}.` });
        return;
      }
      const lineTotal = acc.priceCents * line.quantity + acc.shippingFeeCents;
      totalCents += lineTotal;
      accessoryLines.push({ sku: acc.sku, name: acc.name, quantity: line.quantity, totalCents: lineTotal });
    }
    snapshotItems.accessories = accessoryLines;

    if (totalCents <= 0) {
      res.status(400).json({ error: 'Une commande doit contenir au moins un article valide.' });
      return;
    }

    const orderNumber = `CMD-FR-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
    const initialOrderStatus = 'in_validation';

    const { data: order, error: orderErr } = await client
      .from('orders')
      .insert({
        order_number: orderNumber,
        user_id: req.user!.id,
        order_type: parsed.data.orderType,
        market_code: 'FR',
        currency: 'EUR',
        total_cents: totalCents,
        paid_cents: 0,
        status: initialOrderStatus,
        contract_accepted_at: new Date().toISOString(),
        snapshot_json: snapshotItems,
      })
      .select()
      .single();

    if (orderErr || !order) {
      res.status(500).json({ error: orderErr?.message ?? 'Erreur création commande.' });
      return;
    }

    const { data: payment, error: payErr } = await client
      .from('payments')
      .insert({
        idempotency_key: parsed.data.idempotencyKey,
        order_id: order.id,
        user_id: req.user!.id,
        provider: parsed.data.paymentProvider,
        provider_intent_id: parsed.data.txHash,
        environment_mode: 'onchain',
        amount_cents: totalCents,
        currency: 'EUR',
        status: 'pending',
        webhook_verified: false,
        wallet_address: parsed.data.walletAddress,
        tx_hash: parsed.data.txHash,
        network_chain_id: parsed.data.networkChainId ?? null,
        token_symbol: parsed.data.tokenSymbol ?? 'ETH',
        crypto_amount: parsed.data.cryptoAmount ?? null,
      })
      .select()
      .single();

    if (payErr) {
      res.status(500).json({ error: payErr.message });
      return;
    }

    await client.from('order_status_history').insert({
      order_id: order.id,
      previous_status: 'draft',
      new_status: initialOrderStatus,
      changed_by: req.user!.id,
      reason: `Paiement intégral MetaMask transmis (${parsed.data.txHash.slice(0, 12)}…) · Vérification blockchain en cours`,
    });

    res.status(201).json({
      order,
      payment,
      notice:
        'Transaction crypto sécurisée MetaMask enregistrée. Votre commande passe en vérification et sera confirmée automatiquement.',
    });
  });

  // Create MY TESLA PLAN with initial MetaMask deposit
  router.post('/acquisition-plans', requireSupabaseAuth, async (req: AuthenticatedRequest, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ error: 'Supabase requis pour enregistrer un plan.', code: 'SUPABASE_NOT_CONFIGURED' });
      return;
    }

    const parsed = acquisitionPlanCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Paramètres de souscription MY TESLA PLAN invalides.', details: parsed.error.flatten() });
      return;
    }

    const client = getSupabaseAdminClient() ?? getSupabaseClientWithToken(req.user!.accessToken);
    if (!client) {
      res.status(503).json({ error: 'Client Supabase indisponible.' });
      return;
    }

    const { data: existingPayment } = await client
      .from('payments')
      .select('*')
      .eq('idempotency_key', parsed.data.idempotencyKey)
      .maybeSingle();

    if (existingPayment) {
      res.status(200).json({ idempotentReplay: true, payment: existingPayment });
      return;
    }

    const calc = calculateAcquisitionPlan({
      vehiclePriceEurCents: parsed.data.vehiclePriceEurCents,
      depositPct: parsed.data.depositPct,
      installmentsCount: parsed.data.installmentsCount,
      frequency: parsed.data.frequency,
      displayCurrency: 'EUR',
    });

    const orderNumber = `CMD-PLAN-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
    const { data: order, error: orderErr } = await client
      .from('orders')
      .insert({
        order_number: orderNumber,
        user_id: req.user!.id,
        order_type: 'vehicle',
        market_code: 'FR',
        currency: 'EUR',
        total_cents: calc.vehiclePriceCents,
        paid_cents: 0,
        status: 'in_validation',
        contract_accepted_at: new Date().toISOString(),
        snapshot_json: {
          acquisitionMode: 'installment_plan',
          vehicleSlug: parsed.data.vehicleSlug,
          vehicleLabel: parsed.data.vehicleLabel,
          depositPct: parsed.data.depositPct,
          installmentsCount: parsed.data.installmentsCount,
          frequency: parsed.data.frequency,
        },
      })
      .select()
      .single();

    if (orderErr || !order) {
      res.status(500).json({ error: orderErr?.message ?? 'Erreur création dossier commande.' });
      return;
    }

    const planNumber = `MTP-FR-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
    const { data: plan, error: planErr } = await client
      .from('acquisition_plans')
      .insert({
        plan_number: planNumber,
        user_id: req.user!.id,
        order_id: order.id,
        vehicle_label: parsed.data.vehicleLabel,
        contract_price_cents: calc.vehiclePriceCents,
        initial_deposit_cents: calc.initialDepositCents,
        paid_total_cents: 0,
        currency: 'EUR',
        frequency: calc.frequency,
        installments_count: calc.installmentsCount,
        admin_fee_cents: calc.adminFeeCents,
        grace_period_days: calc.gracePeriodDays,
        status: 'pending_initial_payment',
        is_bank_credit: false,
        contract_accepted_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (planErr || !plan) {
      res.status(500).json({ error: planErr?.message ?? 'Erreur création MY TESLA PLAN.' });
      return;
    }

    const { data: payment, error: payErr } = await client
      .from('payments')
      .insert({
        idempotency_key: parsed.data.idempotencyKey,
        order_id: order.id,
        user_id: req.user!.id,
        provider: 'metamask_eth',
        provider_intent_id: parsed.data.txHash,
        environment_mode: 'onchain',
        amount_cents: calc.initialDepositCents,
        currency: 'EUR',
        status: 'pending',
        webhook_verified: false,
        wallet_address: parsed.data.walletAddress,
        tx_hash: parsed.data.txHash,
        network_chain_id: parsed.data.networkChainId ?? null,
        token_symbol: parsed.data.tokenSymbol,
        crypto_amount: parsed.data.cryptoAmount ?? null,
      })
      .select()
      .single();

    if (payErr || !payment) {
      res.status(500).json({ error: payErr?.message ?? 'Erreur enregistrement premier acompte.' });
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const installmentRows = [
      {
        plan_id: plan.id,
        sequence_number: 0,
        installment_label: 'Acompte initial',
        due_date: todayIso,
        amount_cents: calc.initialDepositCents,
        paid_cents: 0,
        status: 'pending_validation',
        payment_id: payment.id,
        wallet_address: parsed.data.walletAddress,
        tx_hash: parsed.data.txHash,
        crypto_amount: parsed.data.cryptoAmount ?? null,
      },
      ...calc.schedule.map((item) => ({
        plan_id: plan.id,
        sequence_number: item.sequence,
        installment_label: `Échéance ${item.sequence}/${calc.installmentsCount}`,
        due_date: item.dueDate,
        amount_cents: item.amountCents,
        paid_cents: 0,
        status: 'scheduled',
      })),
    ];

    const { data: installments, error: instErr } = await client
      .from('acquisition_installments')
      .insert(installmentRows)
      .select()
      .order('sequence_number', { ascending: true });

    if (instErr) {
      res.status(500).json({ error: instErr.message });
      return;
    }

    await client.from('order_status_history').insert({
      order_id: order.id,
      previous_status: 'draft',
      new_status: 'in_validation',
      changed_by: req.user!.id,
      reason: `MY TESLA PLAN ${planNumber} créé · 1er acompte MetaMask transmis (${parsed.data.txHash.slice(0, 12)}…)`,
    });

    res.status(201).json({ plan, order, payment, installments: installments ?? [] });
  });

  // Pay a scheduled installment in MetaMask
  router.post(
    '/acquisition-plans/:planId/installments/:installmentId/pay-crypto',
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      if (!isSupabaseConfigured()) {
        res.status(503).json({ error: 'Supabase requis.', code: 'SUPABASE_NOT_CONFIGURED' });
        return;
      }

      const parsed = installmentCryptoPaySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Données de règlement crypto invalides.', details: parsed.error.flatten() });
        return;
      }

      const client = getSupabaseAdminClient() ?? getSupabaseClientWithToken(req.user!.accessToken);
      if (!client) {
        res.status(503).json({ error: 'Client Supabase indisponible.' });
        return;
      }

      const { data: existingPayment } = await client
        .from('payments')
        .select('*')
        .eq('idempotency_key', parsed.data.idempotencyKey)
        .maybeSingle();

      if (existingPayment) {
        res.status(200).json({ idempotentReplay: true, payment: existingPayment });
        return;
      }

      const { data: plan } = await client
        .from('acquisition_plans')
        .select('*')
        .eq('id', req.params.planId)
        .eq('user_id', req.user!.id)
        .maybeSingle();

      if (!plan) {
        res.status(404).json({ error: 'Plan MY TESLA PLAN introuvable.' });
        return;
      }

      const { data: installment } = await client
        .from('acquisition_installments')
        .select('*')
        .eq('id', req.params.installmentId)
        .eq('plan_id', plan.id)
        .maybeSingle();

      if (!installment) {
        res.status(404).json({ error: 'Échéance introuvable.' });
        return;
      }

      if (installment.status === 'paid' || installment.status === 'pending_validation') {
        res.status(409).json({ error: 'Cette échéance est déjà réglée ou en attente de validation.' });
        return;
      }

      const { data: payment, error: payErr } = await client
        .from('payments')
        .insert({
          idempotency_key: parsed.data.idempotencyKey,
          order_id: plan.order_id,
          user_id: req.user!.id,
          provider: 'metamask_eth',
          provider_intent_id: parsed.data.txHash,
          environment_mode: 'onchain',
          amount_cents: installment.amount_cents,
          currency: 'EUR',
          status: 'pending',
          webhook_verified: false,
          wallet_address: parsed.data.walletAddress,
          tx_hash: parsed.data.txHash,
          network_chain_id: parsed.data.networkChainId ?? null,
          token_symbol: parsed.data.tokenSymbol,
          crypto_amount: parsed.data.cryptoAmount ?? null,
        })
        .select()
        .single();

      if (payErr || !payment) {
        res.status(500).json({ error: payErr?.message ?? 'Erreur création paiement.' });
        return;
      }

      const { data: updatedInst, error: updErr } = await client
        .from('acquisition_installments')
        .update({
          status: 'pending_validation',
          payment_id: payment.id,
          wallet_address: parsed.data.walletAddress,
          tx_hash: parsed.data.txHash,
          crypto_amount: parsed.data.cryptoAmount ?? null,
        })
        .eq('id', installment.id)
        .select()
        .single();

      if (updErr) {
        res.status(500).json({ error: updErr.message });
        return;
      }

      res.status(200).json({ installment: updatedInst, payment });
    },
  );

  // Support ticket creation
  router.post('/support/tickets', async (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      email: z.string().email(),
      subject: z.string().min(4).max(160),
      message: z.string().min(10).max(3000),
      priority: z.enum(['low', 'normal', 'high']).default('normal'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Formulaire d’assistance invalide.' });
      return;
    }

    const adminClient = getSupabaseAdminClient();
    if (!adminClient) {
      res.status(503).json({
        error: 'Connectez Supabase dans Settings > Secrets pour enregistrer les tickets CRM en base de données.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
      return;
    }

    const ticketNumber = `TCK-FR-${crypto.randomInt(100000, 999999)}`;
    const { data, error } = await adminClient
      .from('support_tickets')
      .insert({
        ticket_number: ticketNumber,
        email: parsed.data.email,
        subject: parsed.data.subject,
        message: parsed.data.message,
        priority: parsed.data.priority,
        status: 'open',
      })
      .select()
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.status(201).json({ ticket: data });
  });

  return router;
}
