import { Router } from 'express';
import { z } from 'zod';
import type { MarketAssetSnapshot, SecFilingSummary } from '../../shared/types.ts';
import { MARKET_ASSETS_LIST, TSLA_MARKET_SNAPSHOT } from '../data/market.ts';
import { loadSiteSettings } from '../data/siteSettings.ts';
import { getSupabaseAdminClient } from '../lib/supabase.ts';

interface LiveQuoteCacheEntry {
  fetchedAt: number;
  priceUsd: number;
  openUsd: number;
  dayHighUsd: number;
  dayLowUsd: number;
  previousCloseUsd: number;
  changeUsd: number;
  changePct: number;
  provider: string;
}

interface SecFilingsCacheEntry {
  fetchedAt: number;
  filings: SecFilingSummary[];
}

const quoteCache = new Map<string, LiveQuoteCacheEntry>();
const secCache = new Map<string, SecFilingsCacheEntry>();
const CACHE_TTL_MS = 60_000;
const SEC_CACHE_TTL_MS = 10 * 60_000;

async function fetchLiveQuote(symbol: 'TSLA' | 'SPCX'): Promise<LiveQuoteCacheEntry | null> {
  // Public equity quote APIs (Finnhub, TwelveData, Alpha Vantage) only support TSLA cleanly.
  // Ticker "SPCX" on NYSE Arca is an unrelated SPAC ETF ("The SPAC and New Issue ETF"), not SpaceX,
  // so SpaceX remains driven by Supabase market_assets_config / SEC filings without ETF price collision.
  if (symbol !== 'TSLA') {
    return null;
  }

  const cached = quoteCache.get(symbol);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached;
  }

  const finnhubKey = process.env.FINNHUB_API_KEY || (process.env.MARKET_DATA_PROVIDER === 'finnhub' ? process.env.TSLA_MARKET_DATA_API_KEY : '');
  const twelveKey = process.env.TWELVEDATA_API_KEY || (process.env.MARKET_DATA_PROVIDER === 'twelvedata' ? process.env.TSLA_MARKET_DATA_API_KEY : '');
  const alphaKey = process.env.ALPHAVANTAGE_API_KEY || (process.env.MARKET_DATA_PROVIDER === 'alphavantage' ? process.env.TSLA_MARKET_DATA_API_KEY : '');

  try {
    if (finnhubKey) {
      const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(finnhubKey)}`, {
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const d = (await res.json()) as { c?: number; o?: number; h?: number; l?: number; pc?: number; d?: number; dp?: number };
        if (d.c && d.c > 0) {
          const entry: LiveQuoteCacheEntry = {
            fetchedAt: Date.now(),
            priceUsd: Number(d.c),
            openUsd: Number(d.o || d.c),
            dayHighUsd: Number(d.h || d.c),
            dayLowUsd: Number(d.l || d.c),
            previousCloseUsd: Number(d.pc || d.c),
            changeUsd: Number(d.d ?? (d.c - (d.pc || d.c))),
            changePct: Number(d.dp ?? 0),
            provider: 'Finnhub Real-Time API',
          };
          quoteCache.set(symbol, entry);
          return entry;
        }
      }
    }

    if (twelveKey) {
      const res = await fetch(`https://api.twelvedata.com/quote?symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(twelveKey)}`, {
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const d = (await res.json()) as Record<string, string>;
        const price = Number(d.close);
        if (Number.isFinite(price) && price > 0) {
          const entry: LiveQuoteCacheEntry = {
            fetchedAt: Date.now(),
            priceUsd: price,
            openUsd: Number(d.open) || price,
            dayHighUsd: Number(d.high) || price,
            dayLowUsd: Number(d.low) || price,
            previousCloseUsd: Number(d.previous_close) || price,
            changeUsd: Number(d.change) || 0,
            changePct: Number(d.percent_change) || 0,
            provider: 'Twelve Data API',
          };
          quoteCache.set(symbol, entry);
          return entry;
        }
      }
    }

    if (alphaKey) {
      const res = await fetch(`https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(alphaKey)}`, {
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const raw = (await res.json()) as { 'Global Quote'?: Record<string, string> };
        const q = raw['Global Quote'];
        const price = q ? Number(q['05. price']) : 0;
        if (q && Number.isFinite(price) && price > 0) {
          const entry: LiveQuoteCacheEntry = {
            fetchedAt: Date.now(),
            priceUsd: price,
            openUsd: Number(q['02. open']) || price,
            dayHighUsd: Number(q['03. high']) || price,
            dayLowUsd: Number(q['04. low']) || price,
            previousCloseUsd: Number(q['08. previous close']) || price,
            changeUsd: Number(q['09. change']) || 0,
            changePct: Number((q['10. change percent'] || '0').replace('%', '')) || 0,
            provider: 'Alpha Vantage API',
          };
          quoteCache.set(symbol, entry);
          return entry;
        }
      }
    }
  } catch {
    // Fall back silently to DB overrides / reference data
  }

  return null;
}

async function fetchSecFilings(symbol: 'TSLA' | 'SPCX'): Promise<SecFilingSummary[]> {
  const secKey = process.env.SEC_API_KEY?.trim();
  if (!secKey) return [];

  const cached = secCache.get(symbol);
  if (cached && Date.now() - cached.fetchedAt < SEC_CACHE_TTL_MS) {
    return cached.filings;
  }

  const query =
    symbol === 'TSLA'
      ? 'ticker:TSLA AND (formType:"10-K" OR formType:"10-Q" OR formType:"8-K")'
      : '(cik:1181412 OR companyName:"SPACE EXPLORATION TECHNOLOGIES")';

  try {
    const res = await fetch('https://api.sec-api.io', {
      method: 'POST',
      headers: {
        Authorization: secKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query,
        from: '0',
        size: '4',
        sort: [{ filedAt: { order: 'desc' } }],
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return [];
    const payload = (await res.json()) as {
      filings?: Array<{
        accessionNo?: string;
        formType?: string;
        filedAt?: string;
        companyName?: string;
        description?: string;
        linkToFilingDetails?: string;
        linkToTxt?: string;
      }>;
    };

    const filings: SecFilingSummary[] = (payload.filings ?? []).slice(0, 4).map((f, idx) => ({
      id: f.accessionNo || `${symbol}-sec-${idx}`,
      formType: f.formType || 'SEC',
      filedAt: (f.filedAt || '').slice(0, 10),
      companyName: f.companyName || (symbol === 'TSLA' ? 'Tesla, Inc.' : 'Space Exploration Technologies Corp.'),
      description: f.description || `Dépôt officiel SEC Form ${f.formType || 'Filing'}`,
      filingUrl: f.linkToFilingDetails || f.linkToTxt || 'https://www.sec.gov/edgar',
    }));

    secCache.set(symbol, { fetchedAt: Date.now(), filings });
    return filings;
  } catch {
    return [];
  }
}

export async function getEnrichedMarketAssets(): Promise<{
  assets: MarketAssetSnapshot[];
  feedMode: 'licensed_live' | 'reference_delayed';
}> {
  const adminClient = getSupabaseAdminClient();
  let dbRows: Record<string, any> = {};

  if (adminClient) {
    try {
      const { data } = await adminClient.from('market_assets_config').select('*');
      if (Array.isArray(data)) {
        dbRows = Object.fromEntries(data.map((r) => [r.symbol, r]));
      }
    } catch {
      // Fallback safely when migration 002 has not been applied yet
    }
  }

  let anyLive = false;
  const enriched = await Promise.all(
    MARKET_ASSETS_LIST.map(async (base): Promise<MarketAssetSnapshot | null> => {
      const row = dbRows[base.symbol];
      if (row && row.is_active === false) {
        return null;
      }

      const merged: MarketAssetSnapshot = row
        ? {
            ...base,
            companyName: row.company_name || base.companyName,
            sectorLabel: row.sector_label || base.sectorLabel,
            priceUsd: Number(row.reference_price_usd) || base.priceUsd,
            previousCloseUsd: Number(row.previous_close_usd) || base.previousCloseUsd,
            openUsd: Number(row.open_usd) || base.openUsd,
            dayHighUsd: Number(row.day_high_usd) || base.dayHighUsd,
            dayLowUsd: Number(row.day_low_usd) || base.dayLowUsd,
            changeUsd: Number(((Number(row.reference_price_usd) || base.priceUsd) - (Number(row.previous_close_usd) || base.previousCloseUsd)).toFixed(2)),
            changePct: Number(
              ((((Number(row.reference_price_usd) || base.priceUsd) - (Number(row.previous_close_usd) || base.previousCloseUsd)) /
                (Number(row.previous_close_usd) || base.previousCloseUsd)) *
                100).toFixed(2),
            ),
            volume: Number(row.volume) || base.volume,
            marketCapBillionsUsd: Number(row.market_cap_billions_usd) || base.marketCapBillionsUsd,
            summary: row.summary || base.summary,
            delayNote: row.delay_note || base.delayNote,
            source: row.source || base.source,
            asOfIso: row.updated_at || base.asOfIso,
          }
        : { ...base };

      const [live, secFilings] = await Promise.all([
        fetchLiveQuote(base.symbol),
        fetchSecFilings(base.symbol),
      ]);

      if (live) {
        anyLive = true;
        return {
          ...merged,
          priceUsd: live.priceUsd,
          openUsd: live.openUsd,
          dayHighUsd: live.dayHighUsd,
          dayLowUsd: live.dayLowUsd,
          previousCloseUsd: live.previousCloseUsd,
          changeUsd: Number(live.changeUsd.toFixed(2)),
          changePct: Number(live.changePct.toFixed(2)),
          marketStatus: 'Temps réel (API)' as const,
          isDelayed: false,
          source: secFilings.length > 0 ? `${live.provider} · SEC EDGAR (sec-api.io)` : live.provider,
          asOfIso: new Date(live.fetchedAt).toISOString(),
          delayNote: `Cotations en direct fournies par ${live.provider}.`,
          secFilings,
        };
      }

      return {
        ...merged,
        source: secFilings.length > 0 ? `${merged.source} · sec-api.io` : merged.source,
        secFilings,
      };
    }),
  );

  return {
    assets: enriched.filter((x): x is MarketAssetSnapshot => x !== null),
    feedMode: anyLive ? 'licensed_live' : 'reference_delayed',
  };
}

const inquirySchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  phoneWhatsapp: z.string().max(40).optional(),
  assetInterest: z.string().min(2).max(60).default('TSLA & SPCX'),
  preferredChannel: z.enum(['whatsapp', 'email']).default('whatsapp'),
  message: z.string().min(8).max(2000),
});

export function createInvestmentRouter(): Router {
  const router = Router();

  router.get('/market/assets', async (_req, res) => {
    const [{ assets, feedMode }, { settings }] = await Promise.all([
      getEnrichedMarketAssets(),
      loadSiteSettings(),
    ]);

    res.json({
      assets,
      feedMode,
      contact: {
        email: settings.contactEmail,
        whatsappNumber: settings.whatsappNumber,
        whatsappPrefill: settings.whatsappPrefill,
        headline: settings.investmentHeadline,
        contactNote: settings.investmentContactNote,
      },
      mandatoryRiskWarnings: [
        'Le cours des actions Tesla (TSLA) et SpaceX (SPCX) fluctue à la hausse comme à la baisse.',
        'Les performances passées ne garantissent jamais les performances futures.',
        'Les frais de courtage et le taux de change EUR/USD influencent tout investissement réel effectué.',
        'Ce portail diffuse exclusivement des données d’information et d’analyse de marché.',
      ],
    });
  });

  // Backward-compatible endpoint
  router.get('/market/tsla', async (_req, res) => {
    const { assets, feedMode } = await getEnrichedMarketAssets();
    const tsla = assets.find((a) => a.symbol === 'TSLA') ?? TSLA_MARKET_SNAPSHOT;
    res.json({
      snapshot: tsla,
      feedMode,
    });
  });

  router.post('/investment/inquiries', async (req, res) => {
    const parsed = inquirySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Veuillez renseigner votre nom, e-mail et question.' });
      return;
    }

    const adminClient = getSupabaseAdminClient();
    if (!adminClient) {
      res.status(503).json({
        error: 'Base Supabase requise dans Settings > Secrets pour enregistrer la demande de contact. Vous pouvez toutefois écrire directement via WhatsApp ou e-mail.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
      return;
    }

    const { data, error } = await adminClient
      .from('investment_inquiries')
      .insert({
        full_name: parsed.data.fullName,
        email: parsed.data.email,
        phone_whatsapp: parsed.data.phoneWhatsapp || null,
        asset_interest: parsed.data.assetInterest,
        preferred_channel: parsed.data.preferredChannel,
        message: parsed.data.message,
        status: 'new',
      })
      .select()
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.status(201).json({ inquiry: data });
  });

  return router;
}
