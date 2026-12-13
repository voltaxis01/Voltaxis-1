import type { SiteSettings } from '../../shared/types.ts';
import { getSupabaseAdminClient } from '../lib/supabase.ts';

const LEGACY_WHATSAPP_PREFILL =
  'Bonjour, je souhaite comprendre l’évolution des marchés Tesla (TSLA) et SpaceX (SPCX) et recevoir vos conseils sur les courtiers adaptés.';

const LEGACY_INVESTMENT_CONTACT_NOTES = [
  'Aucun paiement ni passage d’ordre sur ce site. Écrivez-nous directement par WhatsApp ou e-mail pour comprendre le fonctionnement des marchés et être orienté vers les meilleurs courtiers adaptés à votre profil.',
  'Aucun paiement ni passage d’ordre sur ce site. Écrivez-nous directement par WhatsApp ou e-mail pour comprendre le fonctionnement des marchés et être orienté vers des courtiers adaptés.',
];

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandName: 'VoltAxis Mobility & Capital',
  contactEmail: 'contact@voltaxis-mobility.example',
  whatsappNumber: '+33600000000',
  whatsappPrefill:
    'Bonjour, je souhaite comprendre l’évolution des marchés Tesla (TSLA) et SpaceX (SPCX) et investir.',
  supportPhone: '+33 1 80 00 00 00',
  supportHours: 'Lundi – Samedi · 09:00 – 19:00 CET',
  parisOfficeNote: 'Marché de lancement France (EUR TTC)',
  investmentHeadline: 'Suivi des marchés Tesla (TSLA) & SpaceX (SPCX)',
  investmentContactNote:
    'Paiement sur ce site. Écrivez-nous directement par WhatsApp ou e-mail pour comprendre le fonctionnement des marchés et être orienté vers les meilleurs courtiers adaptés à votre profil.',
  legalNotice:
    'Entreprise indépendante spécialisée dans l’écosystème Tesla et le suivi documentaire des marchés TSLA / SpaceX. Aucune affiliation officielle avec Tesla Inc. ou SpaceX.',
  cryptoWalletAddress: '',
  cryptoNetworkName: 'Ethereum Mainnet / Sepolia',
  cryptoEthEurRate: 3200,
};

export async function loadSiteSettings(): Promise<{ settings: SiteSettings; persisted: boolean }> {
  const adminClient = getSupabaseAdminClient();
  if (!adminClient) {
    return { settings: DEFAULT_SITE_SETTINGS, persisted: false };
  }

  try {
    const { data, error } = await adminClient
      .from('site_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (error || !data) {
      return { settings: DEFAULT_SITE_SETTINGS, persisted: false };
    }

    const parsedRate = Number(data.crypto_eth_eur_rate);
    return {
      persisted: true,
      settings: {
        brandName: data.brand_name || DEFAULT_SITE_SETTINGS.brandName,
        contactEmail: data.contact_email || DEFAULT_SITE_SETTINGS.contactEmail,
        whatsappNumber: data.whatsapp_number || DEFAULT_SITE_SETTINGS.whatsappNumber,
        whatsappPrefill:
          data.whatsapp_prefill && data.whatsapp_prefill !== LEGACY_WHATSAPP_PREFILL
            ? data.whatsapp_prefill
            : DEFAULT_SITE_SETTINGS.whatsappPrefill,
        supportPhone: data.support_phone || DEFAULT_SITE_SETTINGS.supportPhone,
        supportHours: data.support_hours || DEFAULT_SITE_SETTINGS.supportHours,
        parisOfficeNote: data.paris_office_note || DEFAULT_SITE_SETTINGS.parisOfficeNote,
        investmentHeadline: data.investment_headline || DEFAULT_SITE_SETTINGS.investmentHeadline,
        investmentContactNote:
          data.investment_contact_note &&
          !LEGACY_INVESTMENT_CONTACT_NOTES.includes(data.investment_contact_note)
            ? data.investment_contact_note
            : DEFAULT_SITE_SETTINGS.investmentContactNote,
        legalNotice: data.legal_notice || DEFAULT_SITE_SETTINGS.legalNotice,
        cryptoWalletAddress: typeof data.crypto_wallet_address === 'string' ? data.crypto_wallet_address : '',
        cryptoNetworkName: data.crypto_network_name || DEFAULT_SITE_SETTINGS.cryptoNetworkName,
        cryptoEthEurRate: Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : DEFAULT_SITE_SETTINGS.cryptoEthEurRate,
        updatedAt: data.updated_at,
      },
    };
  } catch {
    return { settings: DEFAULT_SITE_SETTINGS, persisted: false };
  }
}
