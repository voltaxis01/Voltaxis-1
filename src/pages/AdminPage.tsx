import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Database,
  ExternalLink,
  FileText,
  Filter,
  Layers,
  LayoutDashboard,
  Mail,
  Menu,
  MessageSquare,
  RefreshCw,
  Save,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { MarketAssetSnapshot, RbacRoleCode, SiteSettings, SystemIntegrationStatus } from '../../shared/types';
import { AdminLiveChatPanel } from '../components/AdminLiveChatPanel';
import { SuperAdminRolesPanel } from '../components/SuperAdminRolesPanel';
import { usePlatform } from '../context/PlatformContext';
import { formatModuleMode, formatMoneyCents, formatOrderStatus } from '../utils/format';
import {
  connectMetaMaskWallet,
  estimateEthFromEurCents,
  isMetaMaskAvailable,
  isValidEvmAddress,
} from '../utils/metamask';

interface InquiryRow {
  id: string;
  full_name: string;
  email: string;
  phone_whatsapp?: string | null;
  asset_interest: string;
  preferred_channel: string;
  message: string;
  status: string;
  created_at: string;
}

interface AdminInstallmentRow {
  id: string;
  sequence_number: number;
  installment_label: string;
  due_date: string;
  amount_cents: number;
  paid_cents: number;
  status: string;
  tx_hash?: string | null;
  wallet_address?: string | null;
  crypto_amount?: string | null;
}

interface AdminPlanRow {
  id: string;
  plan_number: string;
  vehicle_label: string;
  clientEmail?: string;
  clientName?: string;
  contract_price_cents: number;
  paid_total_cents: number;
  status: string;
  installments: AdminInstallmentRow[];
}

interface AdminOrderRow {
  id: string;
  order_number: string;
  order_type: string;
  clientEmail?: string;
  clientName?: string;
  total_cents: number;
  paid_cents: number;
  status: any;
  created_at: string;
  latestPayment?: {
    id: string;
    provider: string;
    status: string;
    tx_hash?: string | null;
    wallet_address?: string | null;
    crypto_amount?: string | null;
  } | null;
}

interface AdminOverviewData {
  rolesCatalog: { code: RbacRoleCode; label: string; scope: string }[];
  commerceStats: { ordersCount: number; quotesCount: number; plansCount: number; ticketsCount: number };
  inquiryStats: { totalInquiriesCount: number; newInquiriesCount: number };
  investmentInquiries: InquiryRow[];
  allOrders: AdminOrderRow[];
  allAcquisitionPlans: AdminPlanRow[];
  catalogCounts: { vehicleModels: number; accessories: number };
  siteSettings: SiteSettings;
  marketAssets: MarketAssetSnapshot[];
  marketFeedMode: string;
  priceAlerts: {
    modelName: string;
    variantName: string;
    validationStatus: string;
    validUntil: string;
    source: string;
  }[];
  auditLogs: {
    id: string;
    action: string;
    target_table?: string;
    created_at: string;
  }[];
  moduleStatuses: SystemIntegrationStatus[];
}

export type AdminSectionKey =
  | 'overview'
  | 'live_chat'
  | 'orders'
  | 'plans'
  | 'crypto'
  | 'markets'
  | 'inquiries'
  | 'roles'
  | 'settings'
  | 'audit';

interface NavSection {
  key: AdminSectionKey;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  description: string;
  scopeRoles: RbacRoleCode[];
  badge?: (data: AdminOverviewData | null) => { text: string; variant: 'default' | 'accent' | 'warn' } | null;
}

interface NavGroup {
  groupTitle: string;
  items: NavSection[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupTitle: 'Pilotage & Assistance',
    items: [
      {
        key: 'overview',
        label: 'Vue d’ensemble',
        shortLabel: 'Synthèse',
        icon: LayoutDashboard,
        description: 'Métriques globales, état des intégrations et alertes tarifaires France.',
        scopeRoles: ['super_admin', 'admin', 'commercial_director', 'financial_analyst', 'read_only_auditor'],
      },
      {
        key: 'live_chat',
        label: 'Chat IA & Relais direct',
        shortLabel: 'Chat IA',
        icon: MessageSquare,
        description: 'Surveillance en direct des sessions, alertes de blocage et reprise en main.',
        scopeRoles: ['super_admin', 'admin', 'support_manager', 'tech_admin'],
        badge: () => ({ text: 'Live', variant: 'accent' }),
      },
    ],
  },
  {
    groupTitle: 'Commandes & Finances',
    items: [
      {
        key: 'orders',
        label: 'Commandes Clients',
        shortLabel: 'Commandes',
        icon: ShoppingBag,
        description: 'Suivi du cycle de commande en 15 étapes et validation des règlements MetaMask.',
        scopeRoles: ['super_admin', 'admin', 'order_manager', 'auto_manager', 'accountant'],
        badge: (d) =>
          d?.allOrders?.length ? { text: String(d.allOrders.length), variant: 'default' } : null,
      },
      {
        key: 'plans',
        label: 'Échéanciers MY TESLA PLAN',
        shortLabel: 'Échéanciers',
        icon: CalendarClock,
        description: 'Validation des versements par acompte et synchronisation du tableau de bord client.',
        scopeRoles: ['super_admin', 'admin', 'order_manager', 'accountant'],
        badge: (d) =>
          d?.allAcquisitionPlans?.length ? { text: String(d.allAcquisitionPlans.length), variant: 'default' } : null,
      },
      {
        key: 'crypto',
        label: 'Wallet Crypto Réception',
        shortLabel: 'Paiements',
        icon: Wallet,
        description: 'Adresse officielle de réception MetaMask, réseau Ethereum et taux de change.',
        scopeRoles: ['super_admin', 'admin', 'accountant', 'tech_admin'],
        badge: () => ({ text: 'EVM', variant: 'default' }),
      },
    ],
  },
  {
    groupTitle: 'Marchés & Relations Clients',
    items: [
      {
        key: 'markets',
        label: 'Fiches TSLA & SpaceX',
        shortLabel: 'Marchés',
        icon: TrendingUp,
        description: 'Cotations NASDAQ, valorisations, métriques de séance et données documentaires.',
        scopeRoles: ['super_admin', 'admin', 'financial_analyst', 'commercial_director'],
        badge: () => ({ text: 'NASDAQ', variant: 'default' }),
      },
      {
        key: 'inquiries',
        label: 'Demandes Investissement',
        shortLabel: 'Demandes',
        icon: Mail,
        description: 'Boîte de réception des demandes d’orientation vers WhatsApp et e-mail.',
        scopeRoles: ['super_admin', 'admin', 'support_manager', 'commercial_director', 'financial_analyst'],
        badge: (d) =>
          d?.inquiryStats?.newInquiriesCount
            ? { text: `${d.inquiryStats.newInquiriesCount} new`, variant: 'accent' }
            : null,
      },
    ],
  },
  {
    groupTitle: 'Gouvernance & Système',
    items: [
      {
        key: 'roles',
        label: 'Attribution des Rôles',
        shortLabel: 'Rôles RBAC',
        icon: ShieldCheck,
        description: 'Console exclusive Super Administrateur et référentiel des 14 périmètres de responsabilité.',
        scopeRoles: ['super_admin'],
        badge: () => ({ text: 'Super Admin', variant: 'warn' }),
      },
      {
        key: 'settings',
        label: 'Paramètres de la Plateforme',
        shortLabel: 'Paramètres',
        icon: Settings,
        description: 'Coordonnées de contact, WhatsApp prérempli, téléphone support et mentions légales.',
        scopeRoles: ['super_admin', 'admin', 'marketing_manager', 'tech_admin'],
      },
      {
        key: 'audit',
        label: 'Journal d’Audit & Sécurité',
        shortLabel: 'Audit',
        icon: FileText,
        description: 'Traçabilité complète des actions administratives et modifications système.',
        scopeRoles: ['super_admin', 'admin', 'read_only_auditor', 'tech_admin'],
      },
    ],
  },
];

const ROLE_PRESETS: { code: string; label: string }[] = [
  { code: 'all', label: 'Toutes les sections (Vue complète)' },
  { code: 'super_admin', label: 'Super Administrateur' },
  { code: 'admin', label: 'Administrateur général' },
  { code: 'order_manager', label: 'Gestionnaire des commandes' },
  { code: 'accountant', label: 'Comptable & Trésorerie' },
  { code: 'support_manager', label: 'Responsable Support' },
  { code: 'financial_analyst', label: 'Analyste Financier' },
  { code: 'commercial_director', label: 'Directeur Commercial' },
  { code: 'marketing_manager', label: 'Responsable Marketing' },
  { code: 'read_only_auditor', label: 'Auditeur' },
];

export function AdminPage() {
  const { user, accessToken, refreshSiteSettings, showToast } = usePlatform();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = (searchParams.get('tab') as AdminSectionKey) || 'overview';

  const [activeSection, setActiveSection] = useState<AdminSectionKey>(currentTab);
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [modules, setModules] = useState<SystemIntegrationStatus[]>([]);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [rbacError, setRbacError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Site Settings editable form
  const [settingsForm, setSettingsForm] = useState<SiteSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Market Assets editable form
  const [selectedAssetSymbol, setSelectedAssetSymbol] = useState<'TSLA' | 'SPCX'>('TSLA');
  const [assetForm, setAssetForm] = useState<{
    companyName: string;
    sectorLabel: string;
    referencePriceUsd: string;
    previousCloseUsd: string;
    openUsd: string;
    dayHighUsd: string;
    dayLowUsd: string;
    volume: string;
    marketCapBillionsUsd: string;
    summary: string;
    delayNote: string;
    source: string;
    isActive: boolean;
  } | null>(null);
  const [savingAsset, setSavingAsset] = useState(false);
  const [savingCrypto, setSavingCrypto] = useState(false);
  const [cryptoFeedback, setCryptoFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [settingsFeedback, setSettingsFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [validatingId, setValidatingId] = useState<string | null>(null);
  const [orderNextStatusMap, setOrderNextStatusMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const tabFromUrl = searchParams.get('tab') as AdminSectionKey;
    if (tabFromUrl && tabFromUrl !== activeSection) {
      setActiveSection(tabFromUrl);
    }
  }, [searchParams]);

  function switchSection(sectionKey: AdminSectionKey) {
    setActiveSection(sectionKey);
    setSearchParams({ tab: sectionKey });
    setMobileMenuOpen(false);
  }

  async function reloadOverview() {
    setLoading(true);
    setRbacError(null);
    const headers: Record<string, string> = {};
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    try {
      const r = await fetch('/api/v1/admin/overview', { headers });
      const data = await r.json();
      if (!r.ok) {
        setOverview(null);
        setRbacError(data.error || 'Accès réservé aux rôles autorisés.');
        return;
      }
      setOverview(data);
      if (data.siteSettings) setSettingsForm(data.siteSettings);
    } catch {
      setRbacError('Erreur lors du chargement des données de gestion.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetch('/api/v1/system/modes')
      .then((r) => r.json())
      .then((d) => setModules(d.modules ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    void reloadOverview();
  }, [user, accessToken]);

  useEffect(() => {
    if (!overview?.marketAssets) return;
    const found = overview.marketAssets.find((a) => a.symbol === selectedAssetSymbol);
    if (!found) return;
    setAssetForm({
      companyName: found.companyName,
      sectorLabel: found.sectorLabel,
      referencePriceUsd: String(found.priceUsd),
      previousCloseUsd: String(found.previousCloseUsd),
      openUsd: String(found.openUsd),
      dayHighUsd: String(found.dayHighUsd),
      dayLowUsd: String(found.dayLowUsd),
      volume: String(found.volume),
      marketCapBillionsUsd: String(found.marketCapBillionsUsd),
      summary: found.summary,
      delayNote: found.delayNote,
      source: found.source,
      isActive: true,
    });
  }, [overview, selectedAssetSymbol]);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!settingsForm) return;
    setSavingSettings(true);
    setSettingsFeedback(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const res = await fetch('/api/v1/admin/site-settings', {
        method: 'PUT',
        headers,
        body: JSON.stringify(settingsForm),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'Échec de mise à jour des paramètres.';
        setSettingsFeedback({ type: 'err', text: msg });
        showToast(msg);
        return;
      }
      await refreshSiteSettings();
      setSettingsFeedback({ type: 'ok', text: 'Paramètres généraux et coordonnées enregistrés avec succès.' });
      showToast('Paramètres de la plateforme enregistrés.');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleImportMetaMaskAddress() {
    setCryptoFeedback(null);
    try {
      const { address } = await connectMetaMaskWallet();
      if (settingsForm) {
        setSettingsForm({ ...settingsForm, cryptoWalletAddress: address });
      }
      setCryptoFeedback({
        type: 'ok',
        text: `Adresse importée depuis MetaMask (${address}). Cliquez sur « Enregistrer l’adresse crypto » pour l’activer.`,
      });
    } catch (err) {
      setCryptoFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Impossible de récupérer l’adresse depuis MetaMask.',
      });
    }
  }

  async function handleSaveCryptoSettings(e: FormEvent) {
    e.preventDefault();
    if (!settingsForm) return;
    const trimmed = settingsForm.cryptoWalletAddress.trim();
    if (!isValidEvmAddress(trimmed)) {
      setCryptoFeedback({
        type: 'err',
        text: 'Adresse invalide : saisissez une adresse EVM / MetaMask complète commençant par 0x suivie de 40 caractères hexadécimaux.',
      });
      return;
    }

    setSavingCrypto(true);
    setCryptoFeedback(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const res = await fetch('/api/v1/admin/crypto-settings', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          cryptoWalletAddress: trimmed,
          cryptoNetworkName: settingsForm.cryptoNetworkName.trim() || 'Ethereum Mainnet / Sepolia',
          cryptoEthEurRate: Number(settingsForm.cryptoEthEurRate) || 3200,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'Impossible d’enregistrer l’adresse crypto.';
        setCryptoFeedback({ type: 'err', text: msg });
        showToast(msg);
        return;
      }

      setSettingsForm({ ...settingsForm, cryptoWalletAddress: trimmed });
      await refreshSiteSettings();
      await reloadOverview();
      setCryptoFeedback({
        type: 'ok',
        text: `Adresse crypto ${trimmed} enregistrée et active pour les paiements clients.`,
      });
      showToast('Adresse crypto de réception activée sur la plateforme.');
    } finally {
      setSavingCrypto(false);
    }
  }

  async function handleSaveMarketAsset(e: FormEvent) {
    e.preventDefault();
    if (!assetForm) return;
    setSavingAsset(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const res = await fetch(`/api/v1/admin/market-assets/${selectedAssetSymbol}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          companyName: assetForm.companyName,
          sectorLabel: assetForm.sectorLabel,
          referencePriceUsd: Number(assetForm.referencePriceUsd),
          previousCloseUsd: Number(assetForm.previousCloseUsd),
          openUsd: Number(assetForm.openUsd),
          dayHighUsd: Number(assetForm.dayHighUsd),
          dayLowUsd: Number(assetForm.dayLowUsd),
          volume: Math.round(Number(assetForm.volume)),
          marketCapBillionsUsd: Number(assetForm.marketCapBillionsUsd),
          summary: assetForm.summary,
          delayNote: assetForm.delayNote,
          source: assetForm.source,
          isActive: assetForm.isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Impossible de mettre à jour la fiche actif.');
        return;
      }
      showToast(`Configuration de ${selectedAssetSymbol} enregistrée avec succès.`);
    } finally {
      setSavingAsset(false);
    }
  }

  async function handleValidateInstallment(installmentId: string) {
    setValidatingId(installmentId);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const res = await fetch(`/api/v1/admin/installments/${installmentId}/validate`, {
        method: 'POST',
        headers,
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Erreur lors de la validation de l’échéance.');
        return;
      }
      showToast('Échéance validée. Le tableau de bord client est automatiquement mis à jour.');
      await reloadOverview();
    } finally {
      setValidatingId(null);
    }
  }

  async function handleValidateCryptoOrder(orderId: string) {
    setValidatingId(orderId);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const nextStatus = orderNextStatusMap[orderId] || 'payment_confirmed';
      const res = await fetch(`/api/v1/admin/orders/${orderId}/validate-crypto`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Impossible de valider cette commande.');
        return;
      }
      showToast(`Commande mise à jour (${nextStatus}) et synchronisée chez le client.`);
      await reloadOverview();
    } finally {
      setValidatingId(null);
    }
  }

  // Find active section metadata
  const currentSectionMeta =
    NAV_GROUPS.flatMap((g) => g.items).find((item) => item.key === activeSection) || NAV_GROUPS[0].items[0];

  // Helper to test if a section matches the role preset filter
  function isSectionInRoleFilter(section: NavSection): boolean {
    if (roleFilter === 'all') return true;
    return section.scopeRoles.includes(roleFilter as RbacRoleCode);
  }

  return (
    <div className="min-h-screen bg-[#FBFBFB]">
      {/* Top Banner Navigation Bar */}
      <div className="border-b border-black/10 bg-white sticky top-0 z-30 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-md border border-black/15 hover:bg-[#F4F4F4]"
            aria-label="Ouvrir la navigation latérale"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-[#111111] text-white rounded flex items-center justify-center font-bold text-xs">
              VA
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-sm tracking-tight text-[#111111]">
                  VoltAxis Console
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#F4F4F4] text-[#8A8A8A] rounded border border-black/10">
                  v2026
                </span>
              </div>
              <p className="text-[11px] text-[#8A8A8A] hidden sm:block">
                Tableaux de bord des rôles &amp; gouvernance opérationnelle
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => void reloadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-black/15 rounded-md hover:bg-[#F4F4F4] transition-colors"
            title="Rafraîchir les données"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualiser</span>
          </button>

          <Link
            to="/compte"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#111111] text-white rounded-md hover:bg-[#1C1C1C] transition-colors"
          >
            <span>{user ? 'Mon compte' : 'Connexion'}</span>
            <ExternalLink className="w-3 h-3 opacity-70" />
          </Link>
        </div>
      </div>

      {/* Main Two-Column Layout with Fixed Left Sidebar */}
      <div className="max-w-[1600px] mx-auto flex flex-col lg:flex-row">
        {/* Left Sidebar */}
        <aside
          className={`lg:w-72 shrink-0 bg-white border-r border-black/10 flex flex-col lg:min-h-[calc(100vh-57px)] lg:sticky lg:top-[57px] ${
            mobileMenuOpen ? 'block' : 'hidden lg:flex'
          }`}
        >
          {/* User Info & Role Perspective Dropdown */}
          <div className="p-4 border-b border-black/10 space-y-3 bg-[#FAFAFA]">
            {user ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#8A8A8A]">
                    Opérateur connecté
                  </span>
                  <span className="w-2 h-2 rounded-full bg-[#16A34A]" title="Session active" />
                </div>
                <p className="text-xs font-semibold text-[#111111] truncate">{user.email}</p>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {user.roles.length > 0 ? (
                    user.roles.map((r) => (
                      <span
                        key={r}
                        className={`text-[10px] font-mono px-2 py-0.5 rounded border font-medium ${
                          r === 'super_admin'
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-white text-[#111111] border-black/15'
                        }`}
                      >
                        {r === 'super_admin' ? 'Super Admin' : r}
                      </span>
                    ))
                  ) : (
                    <span className="text-[10px] text-[#8A8A8A]">Aucun rôle attribué</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-xs text-[#8A8A8A]">
                Authentification requise pour activer l’ensemble des fonctionnalités.
              </div>
            )}

            {/* Role Filter Selector */}
            <div className="pt-2 border-t border-black/10">
              <label htmlFor="role-filter-select" className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8A8A8A] mb-1.5">
                <Filter className="w-3 h-3" />
                <span>Filtrer les tableaux de bord</span>
              </label>
              <select
                id="role-filter-select"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="w-full text-xs bg-white border border-black/15 rounded-md px-2.5 py-1.5 focus:border-[#111111] focus:outline-none"
              >
                {ROLE_PRESETS.map((preset) => (
                  <option key={preset.code} value={preset.code}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Grouped Navigation Links */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-5">
            {NAV_GROUPS.map((group) => {
              const visibleItems = group.items.filter(isSectionInRoleFilter);
              if (visibleItems.length === 0) return null;

              return (
                <div key={group.groupTitle} className="space-y-1">
                  <p className="px-3 text-[10px] font-mono uppercase tracking-wider text-[#8A8A8A]">
                    {group.groupTitle}
                  </p>
                  <div className="space-y-0.5">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const isSelected = activeSection === item.key;
                      const badgeInfo = item.badge ? item.badge(overview) : null;

                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => switchSection(item.key)}
                          className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-md transition-all text-left ${
                            isSelected
                              ? 'bg-[#111111] text-white font-semibold shadow-sm'
                              : 'text-[#111111] hover:bg-[#F4F4F4]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isSelected ? 'text-white' : 'text-[#8A8A8A]'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </div>

                          {badgeInfo && (
                            <span
                              className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded shrink-0 ml-1.5 ${
                                isSelected
                                  ? 'bg-white/20 text-white'
                                  : badgeInfo.variant === 'accent'
                                    ? 'bg-[#E82127]/10 text-[#E82127]'
                                    : badgeInfo.variant === 'warn'
                                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                      : 'bg-[#F4F4F4] text-[#8A8A8A]'
                              }`}
                            >
                              {badgeInfo.text}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>

          {/* Sidebar Footer */}
          <div className="p-3 border-t border-black/10 bg-[#FAFAFA] text-[11px] text-[#8A8A8A] flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#111111]" />
              <span>10 sections dédiées</span>
            </span>
            <span className="font-mono text-[10px]">Multi-rôles</span>
          </div>
        </aside>

        {/* Right Main Content Workspace */}
        <main className="flex-1 p-4 sm:p-8 lg:p-10 min-w-0">
          {/* Breadcrumb Header */}
          <div className="border-b border-black/10 pb-5 mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#8A8A8A] mb-1">
                <span>Console de Gestion</span>
                <ChevronRight className="w-3 h-3" />
                <span className="font-medium text-[#111111]">{currentSectionMeta.label}</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111111]">
                {currentSectionMeta.label}
              </h1>
              <p className="text-xs text-[#8A8A8A] mt-1 max-w-2xl leading-relaxed">
                {currentSectionMeta.description}
              </p>
            </div>

            {/* Quick Scope Indicator */}
            <div className="flex items-center gap-2 self-start md:self-auto">
              <span className="text-[11px] font-mono text-[#8A8A8A] px-2.5 py-1 bg-white border border-black/10 rounded">
                Profils : {currentSectionMeta.scopeRoles.join(' · ')}
              </span>
            </div>
          </div>

          {/* Loading State */}
          {loading && (
            <div className="space-y-4">
              <div className="h-28 bg-[#F4F4F4] rounded-lg animate-pulse" />
              <div className="h-64 bg-[#F4F4F4] rounded-lg animate-pulse" />
            </div>
          )}

          {/* Error Banner */}
          {!loading && rbacError && (
            <div className="border border-black/15 rounded-lg p-6 bg-[#F4F4F4] space-y-3">
              <div className="flex items-start gap-2.5">
                <Shield className="w-5 h-5 text-[#E82127] shrink-0 mt-0.5" />
                <div>
                  <p className="font-display text-base font-bold">Accès restreint aux rôles autorisés</p>
                  <p className="text-xs text-[#111111]/85 mt-1">{rbacError}</p>
                </div>
              </div>
              <p className="text-xs text-[#8A8A8A] leading-relaxed">
                Pour consulter et piloter cette section, veuillez vous connecter avec un compte possédant les
                habilitations requises.
              </p>
            </div>
          )}

          {/* Loaded Main Content Sections */}
          {!loading && overview && (
            <div className="space-y-8">
              {/* SECTION 1: OVERVIEW */}
              {activeSection === 'overview' && (
                <div className="space-y-8">
                  {/* KPI Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="border border-black/10 rounded-lg p-6 bg-white space-y-4">
                      <div className="flex items-center justify-between border-b border-black/10 pb-3">
                        <h2 className="font-display text-base font-bold">Commerce Automobile (France)</h2>
                        <span className="text-xs font-mono text-[#8A8A8A]">Catalogue direct</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono tabular-nums">
                        <div>
                          <p className="text-xs text-[#8A8A8A] font-sans">Modèles</p>
                          <p className="text-xl font-bold mt-1">{overview.catalogCounts.vehicleModels}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#8A8A8A] font-sans">Commandes</p>
                          <p className="text-xl font-bold mt-1">{overview.commerceStats.ordersCount}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#8A8A8A] font-sans">Plans actifs</p>
                          <p className="text-xl font-bold mt-1 text-[#16A34A]">{overview.commerceStats.plansCount}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#8A8A8A] font-sans">Accessoires</p>
                          <p className="text-xl font-bold mt-1">{overview.catalogCounts.accessories}</p>
                        </div>
                      </div>
                    </div>

                    <div className="border border-black/10 rounded-lg p-6 bg-white space-y-4">
                      <div className="flex items-center justify-between border-b border-black/10 pb-3">
                        <h2 className="font-display text-base font-bold">Marchés TSLA &amp; SpaceX</h2>
                        <span className="text-xs font-mono text-[#8A8A8A]">NASDAQ &amp; SEC</span>
                      </div>
                      <div className="grid grid-cols-3 gap-4 font-mono tabular-nums">
                        <div>
                          <p className="text-xs text-[#8A8A8A] font-sans">Actifs suivis</p>
                          <p className="text-xl font-bold mt-1">{overview.marketAssets.length}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#8A8A8A] font-sans">Demandes reçues</p>
                          <p className="text-xl font-bold mt-1">{overview.inquiryStats.totalInquiriesCount}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#8A8A8A] font-sans">Nouvelles demandes</p>
                          <p className="text-xl font-bold mt-1 text-[#E82127]">{overview.inquiryStats.newInquiriesCount}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Modules Matrix */}
                  <div className="border border-black/10 rounded-lg overflow-hidden bg-white">
                    <div className="bg-[#F4F4F4] px-5 py-3 border-b border-black/10 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Database className="w-4 h-4 text-[#111111]" />
                        <h2 className="font-display text-sm font-bold">État des modules et intégrations</h2>
                      </div>
                      <span className="text-xs font-mono text-[#8A8A8A]">{modules.length} services</span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-white border-b border-black/10 text-[#8A8A8A]">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Module</th>
                            <th className="py-2.5 px-4 font-semibold">Domaine</th>
                            <th className="py-2.5 px-4 font-semibold">Mode actif</th>
                            <th className="py-2.5 px-4 font-semibold">Détails opérationnels</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/5">
                          {modules.map((m) => (
                            <tr key={m.moduleKey}>
                              <td className="py-3 px-4 font-semibold">{m.label}</td>
                              <td className="py-3 px-4 text-[#8A8A8A]">{m.domain}</td>
                              <td className="py-3 px-4 font-mono font-semibold">
                                <span
                                  className={
                                    m.mode === 'production'
                                      ? 'text-[#16A34A]'
                                      : m.mode === 'disabled'
                                        ? 'text-[#DC2626]'
                                        : 'text-[#111111]'
                                  }
                                >
                                  {formatModuleMode(m.mode)}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-[#8A8A8A]">{m.details}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Price Alerts */}
                  <div className="border border-black/10 rounded-lg p-6 bg-white space-y-4">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-[#F59E0B]" />
                      <h2 className="font-display text-base font-bold">Validité des tarifs catalogue (France)</h2>
                    </div>
                    {overview.priceAlerts.length === 0 ? (
                      <p className="text-xs text-[#16A34A] font-medium">
                        Tous les tarifs du catalogue France sont à jour et vérifiés.
                      </p>
                    ) : (
                      <div className="divide-y divide-black/10 text-xs">
                        {overview.priceAlerts.map((pa, idx) => (
                          <div key={idx} className="py-2.5 flex items-center justify-between">
                            <span>
                              {pa.modelName} — {pa.variantName} ({pa.source})
                            </span>
                            <span className="font-mono text-[#F59E0B]">
                              {pa.validationStatus} · valable jusqu’au {pa.validUntil}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SECTION 2: LIVE CHAT */}
              {activeSection === 'live_chat' && (
                <div className="space-y-4">
                  <AdminLiveChatPanel accessToken={accessToken} />
                </div>
              )}

              {/* SECTION 3: ORDERS */}
              {activeSection === 'orders' && (
                <div className="space-y-6">
                  <div className="border border-black/10 rounded-lg overflow-hidden bg-white">
                    <div className="bg-[#F4F4F4] px-5 py-3.5 border-b border-black/10 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShoppingBag className="w-4 h-4 text-[#E82127]" />
                        <h2 className="font-display text-sm font-bold">
                          Commandes commerciales &amp; Règlements MetaMask
                        </h2>
                      </div>
                      <span className="font-mono text-xs text-[#8A8A8A]">
                        {overview.allOrders?.length ?? 0} commande(s)
                      </span>
                    </div>

                    {!overview.allOrders || overview.allOrders.length === 0 ? (
                      <p className="p-8 text-xs text-[#8A8A8A]">Aucune commande enregistrée pour le moment.</p>
                    ) : (
                      <div className="divide-y divide-black/10 text-xs">
                        {overview.allOrders.map((ord) => (
                          <div
                            key={ord.id}
                            className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <p className="font-mono font-bold text-sm">
                                {ord.order_number} · {formatMoneyCents(ord.total_cents, 'EUR')} (
                                {formatOrderStatus(ord.status)})
                              </p>
                              <p className="text-[#8A8A8A]">
                                Client : {ord.clientName || ord.clientEmail || 'Inconnu'} · Payé validé :{' '}
                                <span className="font-mono text-[#16A34A] font-semibold">
                                  {formatMoneyCents(ord.paid_cents, 'EUR')}
                                </span>
                              </p>
                              {ord.latestPayment?.tx_hash && (
                                <p className="font-mono text-[11px] text-[#111111]">
                                  Transaction MetaMask : {ord.latestPayment.tx_hash} (
                                  {ord.latestPayment.crypto_amount ?? ''})
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <select
                                value={orderNextStatusMap[ord.id] || 'payment_confirmed'}
                                onChange={(e) =>
                                  setOrderNextStatusMap((prev) => ({ ...prev, [ord.id]: e.target.value }))
                                }
                                className="px-3 py-2 border border-black/15 rounded bg-white text-xs"
                              >
                                <option value="payment_confirmed">Paiement confirmé</option>
                                <option value="confirmed">Commande confirmée</option>
                                <option value="sourcing">En sourcing fournisseur</option>
                                <option value="in_transit">En transit logistique</option>
                                <option value="preparing">En préparation livraison</option>
                                <option value="ready_for_delivery">Prête pour livraison</option>
                                <option value="delivered">Livrée</option>
                              </select>
                              <button
                                type="button"
                                disabled={validatingId === ord.id}
                                onClick={() => void handleValidateCryptoOrder(ord.id)}
                                className="px-4 py-2 bg-[#E82127] text-white text-xs font-semibold rounded hover:bg-[#c81b20] disabled:opacity-50"
                              >
                                {validatingId === ord.id ? 'Validation...' : 'Valider & Synchroniser'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SECTION 4: PLANS */}
              {activeSection === 'plans' && (
                <div className="space-y-6">
                  <div className="border border-black/10 rounded-lg overflow-hidden bg-white">
                    <div className="bg-[#F4F4F4] px-5 py-3.5 border-b border-black/10 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                        <h2 className="font-display text-sm font-bold">
                          Échéanciers MY TESLA PLAN (Validation des acomptes crypto)
                        </h2>
                      </div>
                      <span className="font-mono text-xs text-[#8A8A8A]">
                        {overview.allAcquisitionPlans?.length ?? 0} plan(s)
                      </span>
                    </div>

                    {!overview.allAcquisitionPlans || overview.allAcquisitionPlans.length === 0 ? (
                      <p className="p-8 text-xs text-[#8A8A8A]">Aucun plan d’acquisition par acomptes enregistré.</p>
                    ) : (
                      <div className="divide-y divide-black/10">
                        {overview.allAcquisitionPlans.map((p) => (
                          <div key={p.id} className="p-5 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <p className="font-mono text-xs font-bold">
                                  {p.plan_number} · {p.vehicle_label}
                                </p>
                                <p className="text-xs text-[#8A8A8A]">
                                  Client : {p.clientName || p.clientEmail || 'Inconnu'} · Statut :{' '}
                                  <span className="font-semibold text-[#111111]">{p.status}</span>
                                </p>
                              </div>
                              <p className="font-mono text-xs font-bold tabular-nums">
                                Validé : {formatMoneyCents(p.paid_total_cents, 'EUR')} /{' '}
                                {formatMoneyCents(p.contract_price_cents, 'EUR')}
                              </p>
                            </div>

                            <div className="overflow-x-auto border border-black/10 rounded">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-[#F4F4F4] border-b border-black/10 text-[#8A8A8A]">
                                  <tr>
                                    <th className="py-2 px-3">Échéance</th>
                                    <th className="py-2 px-3">Date</th>
                                    <th className="py-2 px-3 text-right">Montant</th>
                                    <th className="py-2 px-3">Référence</th>
                                    <th className="py-2 px-3">Statut</th>
                                    <th className="py-2 px-3 text-right">Validation</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-black/5">
                                  {p.installments.map((inst) => (
                                    <tr key={inst.id}>
                                      <td className="py-2 px-3 font-medium">{inst.installment_label}</td>
                                      <td className="py-2 px-3 font-mono">{inst.due_date}</td>
                                      <td className="py-2 px-3 font-mono text-right tabular-nums">
                                        {formatMoneyCents(inst.amount_cents, 'EUR')}
                                      </td>
                                      <td className="py-2 px-3 font-mono text-[#8A8A8A]">
                                        {inst.tx_hash ? `${inst.tx_hash.slice(0, 12)}…` : '—'}
                                      </td>
                                      <td className="py-2 px-3 font-semibold">
                                        <span
                                          className={
                                            inst.status === 'paid'
                                              ? 'text-[#16A34A]'
                                              : inst.status === 'pending_validation'
                                                ? 'text-[#E82127]'
                                                : 'text-[#8A8A8A]'
                                          }
                                        >
                                          {inst.status}
                                        </span>
                                      </td>
                                      <td className="py-2 px-3 text-right">
                                        {inst.status === 'paid' ? (
                                          <span className="font-mono text-[11px] text-[#16A34A]">Validé</span>
                                        ) : (
                                          <button
                                            type="button"
                                            disabled={validatingId === inst.id}
                                            onClick={() => void handleValidateInstallment(inst.id)}
                                            className="px-3 py-1 bg-[#111111] text-white text-[11px] font-semibold rounded hover:bg-[#1C1C1C] disabled:opacity-50"
                                          >
                                            {validatingId === inst.id ? 'Validation...' : 'Valider'}
                                          </button>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SECTION 5: CRYPTO WALLET */}
              {activeSection === 'crypto' && settingsForm && (
                <form
                  onSubmit={handleSaveCryptoSettings}
                  className="border border-black/10 rounded-lg p-6 sm:p-8 space-y-6 bg-white"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/10 pb-4">
                    <div className="flex items-start gap-3">
                      <Wallet className="w-5 h-5 text-[#E82127] shrink-0 mt-0.5" />
                      <div>
                        <h2 className="font-display text-lg font-bold">
                          Adresse Crypto Officielle de Réception (MetaMask)
                        </h2>
                        <p className="text-xs text-[#8A8A8A] mt-0.5">
                          Définissez le wallet marchand recevant les acomptes MY TESLA PLAN et les paiements intégraux.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isMetaMaskAvailable() && (
                        <button
                          type="button"
                          onClick={() => void handleImportMetaMaskAddress()}
                          className="px-3.5 py-2 border border-black/20 text-xs font-semibold rounded-md hover:border-black"
                        >
                          Importer depuis MetaMask
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={savingCrypto}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingCrypto ? 'Enregistrement...' : 'Enregistrer l’adresse'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-6">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold">
                          Adresse Wallet Crypto de réception (format 0x…)
                        </label>
                        <span
                          className={`text-[11px] font-mono font-semibold ${
                            isValidEvmAddress(settingsForm.cryptoWalletAddress)
                              ? 'text-[#16A34A]'
                              : 'text-[#F59E0B]'
                          }`}
                        >
                          {isValidEvmAddress(settingsForm.cryptoWalletAddress)
                            ? 'Format EVM valide'
                            : 'Adresse requise (42 car.)'}
                        </span>
                      </div>
                      <input
                        type="text"
                        required
                        value={settingsForm.cryptoWalletAddress}
                        onChange={(e) => setSettingsForm({ ...settingsForm, cryptoWalletAddress: e.target.value })}
                        className="w-full px-3 py-2.5 border border-black/20 rounded-md text-xs font-mono"
                        placeholder="0x0000000000000000000000000000000000000000"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-xs font-semibold mb-1">Réseau de paiement accepté</label>
                      <select
                        value={settingsForm.cryptoNetworkName}
                        onChange={(e) => setSettingsForm({ ...settingsForm, cryptoNetworkName: e.target.value })}
                        className="w-full px-3 py-2.5 border border-black/20 rounded-md text-xs bg-white"
                      >
                        <option value="Ethereum Mainnet (ERC-20)">Ethereum Mainnet (ERC-20)</option>
                        <option value="Ethereum Sepolia Testnet">Ethereum Sepolia Testnet</option>
                        <option value="Ethereum Mainnet / Sepolia">Ethereum Mainnet / Sepolia</option>
                        <option value="Polygon PoS Mainnet">Polygon PoS Mainnet</option>
                        <option value="Arbitrum One">Arbitrum One</option>
                        <option value="Base Mainnet">Base Mainnet</option>
                        <option value="BNB Smart Chain">BNB Smart Chain</option>
                      </select>
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-xs font-semibold mb-1">Taux conversion (1 ETH en EUR)</label>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        required
                        value={settingsForm.cryptoEthEurRate}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, cryptoEthEurRate: Number(e.target.value) || 3200 })
                        }
                        className="w-full px-3 py-2.5 border border-black/20 rounded-md text-xs font-mono"
                      />
                      <p className="text-[11px] text-[#8A8A8A] font-mono mt-1">
                        40 000 € ≈{' '}
                        {estimateEthFromEurCents(4000000, settingsForm.cryptoEthEurRate || 3200).ethAmountStr} ETH
                      </p>
                    </div>
                  </div>

                  {cryptoFeedback && (
                    <p
                      className={`text-xs font-medium ${
                        cryptoFeedback.type === 'ok' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {cryptoFeedback.text}
                    </p>
                  )}
                </form>
              )}

              {/* SECTION 6: MARKETS CONFIG */}
              {activeSection === 'markets' && assetForm && (
                <form
                  onSubmit={handleSaveMarketAsset}
                  className="border border-black/10 rounded-lg p-6 sm:p-8 space-y-6 bg-white"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/10 pb-4">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-[#111111]" />
                      <h2 className="font-display text-lg font-bold">
                        Configuration des fiches marchés (TSLA &amp; SpaceX)
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      {(['TSLA', 'SPCX'] as const).map((sym) => (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => setSelectedAssetSymbol(sym)}
                          className={`px-3 py-1.5 text-xs font-mono font-semibold rounded border ${
                            selectedAssetSymbol === sym
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-white text-[#111111] border-black/15'
                          }`}
                        >
                          {sym}
                        </button>
                      ))}
                      <button
                        type="submit"
                        disabled={savingAsset}
                        className="ml-2 inline-flex items-center gap-1.5 px-4 py-2 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingAsset ? 'Sauvegarde...' : `Enregistrer ${selectedAssetSymbol}`}</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Nom de la société</label>
                      <input
                        type="text"
                        required
                        value={assetForm.companyName}
                        onChange={(e) => setAssetForm({ ...assetForm, companyName: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Secteur affiché</label>
                      <input
                        type="text"
                        required
                        value={assetForm.sectorLabel}
                        onChange={(e) => setAssetForm({ ...assetForm, sectorLabel: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Source documentaire</label>
                      <input
                        type="text"
                        required
                        value={assetForm.source}
                        onChange={(e) => setAssetForm({ ...assetForm, source: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Cours référence (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={assetForm.referencePriceUsd}
                        onChange={(e) => setAssetForm({ ...assetForm, referencePriceUsd: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Clôture préc. (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={assetForm.previousCloseUsd}
                        onChange={(e) => setAssetForm({ ...assetForm, previousCloseUsd: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Capitalisation (Md USD)</label>
                      <input
                        type="number"
                        step="0.1"
                        required
                        value={assetForm.marketCapBillionsUsd}
                        onChange={(e) => setAssetForm({ ...assetForm, marketCapBillionsUsd: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Volume de séance</label>
                      <input
                        type="number"
                        required
                        value={assetForm.volume}
                        onChange={(e) => setAssetForm({ ...assetForm, volume: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Résumé éditorial</label>
                      <textarea
                        rows={2}
                        required
                        value={assetForm.summary}
                        onChange={(e) => setAssetForm({ ...assetForm, summary: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Note de flux / source</label>
                      <textarea
                        rows={2}
                        required
                        value={assetForm.delayNote}
                        onChange={(e) => setAssetForm({ ...assetForm, delayNote: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs"
                      />
                    </div>
                  </div>
                </form>
              )}

              {/* SECTION 7: INQUIRIES */}
              {activeSection === 'inquiries' && (
                <div className="border border-black/10 rounded-lg overflow-hidden bg-white">
                  <div className="bg-[#F4F4F4] px-5 py-3.5 border-b border-black/10 flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold">
                      Demandes d’orientation Investissement (WhatsApp &amp; E-mail)
                    </h2>
                    <span className="font-mono text-xs text-[#8A8A8A]">
                      {overview.investmentInquiries.length} demande(s)
                    </span>
                  </div>
                  {overview.investmentInquiries.length === 0 ? (
                    <p className="p-8 text-xs text-[#8A8A8A]">Aucune demande enregistrée pour le moment.</p>
                  ) : (
                    <div className="divide-y divide-black/10 text-xs">
                      {overview.investmentInquiries.map((inq) => (
                        <div key={inq.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <p className="font-semibold text-sm">
                              {inq.full_name} · <span className="font-mono text-[#E82127]">{inq.asset_interest}</span> ·
                              Canal : <span className="font-medium text-[#111111]">{inq.preferred_channel}</span>
                            </p>
                            <p className="text-[#8A8A8A]">
                              {inq.email} {inq.phone_whatsapp ? `· WhatsApp : ${inq.phone_whatsapp}` : ''}
                            </p>
                            <p className="mt-2 text-[#111111]/85 bg-[#FBFBFB] p-3 rounded border border-black/5">
                              {inq.message}
                            </p>
                          </div>
                          <span className="font-mono text-[#8A8A8A] shrink-0 text-[11px]">
                            {new Date(inq.created_at).toLocaleString('fr-FR')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SECTION 8: ROLES RBAC & GOVERNANCE */}
              {activeSection === 'roles' && (
                <div className="space-y-8">
                  {/* Exclusive Super-Admin Role Assignment Component */}
                  <SuperAdminRolesPanel
                    accessToken={accessToken}
                    currentUserId={user?.id}
                    isSuperAdmin={Boolean(user?.roles.includes('super_admin'))}
                    rolesCatalog={overview.rolesCatalog}
                    onRolesUpdated={() => void reloadOverview()}
                  />

                  {/* RBAC Roles Matrix */}
                  <div className="border border-black/10 rounded-lg overflow-hidden bg-white">
                    <div className="bg-[#F4F4F4] px-5 py-3.5 border-b border-black/10">
                      <h2 className="font-display text-sm font-bold">
                        Référentiel des {overview.rolesCatalog.length} rôles RBAC de la plateforme
                      </h2>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-black/10">
                      {overview.rolesCatalog.map((r) => (
                        <div key={r.code} className="bg-white p-5 text-xs space-y-1">
                          <p className="font-bold text-sm text-[#111111]">{r.label}</p>
                          <p className="font-mono text-[11px] text-[#E82127] font-semibold">{r.code}</p>
                          <p className="text-[#8A8A8A] text-xs leading-relaxed mt-1">{r.scope}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 9: SETTINGS */}
              {activeSection === 'settings' && settingsForm && (
                <form
                  onSubmit={handleSaveSettings}
                  className="border border-black/10 rounded-lg p-6 sm:p-8 space-y-6 bg-white"
                >
                  <div className="flex items-center justify-between border-b border-black/10 pb-4">
                    <div className="flex items-center gap-2">
                      <Settings className="w-5 h-5 text-[#111111]" />
                      <h2 className="font-display text-lg font-bold">
                        Paramètres du site, E-mail de contact &amp; WhatsApp
                      </h2>
                    </div>
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingSettings ? 'Enregistrement...' : 'Enregistrer les paramètres'}</span>
                    </button>
                  </div>

                  {settingsFeedback && (
                    <p
                      className={`text-xs font-medium ${
                        settingsFeedback.type === 'ok' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {settingsFeedback.text}
                    </p>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Nom de la plateforme</label>
                      <input
                        type="text"
                        required
                        value={settingsForm.brandName}
                        onChange={(e) => setSettingsForm({ ...settingsForm, brandName: e.target.value })}
                        className="w-full px-3 py-2 border border-black/15 rounded-md text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">E-mail de contact public</label>
                      <input
                        type="email"
                        required
                        value={settingsForm.contactEmail}
                        onChange={(e) => setSettingsForm({ ...settingsForm, contactEmail: e.target.value })}
                        className="w-full px-3 py-2 border border-black/15 rounded-md text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Numéro WhatsApp (format international)</label>
                      <input
                        type="text"
                        required
                        value={settingsForm.whatsappNumber}
                        onChange={(e) => setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })}
                        className="w-full px-3 py-2 border border-black/15 rounded-md text-sm font-mono"
                        placeholder="+33600000000"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Téléphone support</label>
                      <input
                        type="text"
                        required
                        value={settingsForm.supportPhone}
                        onChange={(e) => setSettingsForm({ ...settingsForm, supportPhone: e.target.value })}
                        className="w-full px-3 py-2 border border-black/15 rounded-md text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Horaires d’assistance</label>
                      <input
                        type="text"
                        required
                        value={settingsForm.supportHours}
                        onChange={(e) => setSettingsForm({ ...settingsForm, supportHours: e.target.value })}
                        className="w-full px-3 py-2 border border-black/15 rounded-md text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Titre section Investissement</label>
                      <input
                        type="text"
                        required
                        value={settingsForm.investmentHeadline}
                        onChange={(e) => setSettingsForm({ ...settingsForm, investmentHeadline: e.target.value })}
                        className="w-full px-3 py-2 border border-black/15 rounded-md text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Message WhatsApp prérempli</label>
                      <textarea
                        rows={2}
                        required
                        value={settingsForm.whatsappPrefill}
                        onChange={(e) => setSettingsForm({ ...settingsForm, whatsappPrefill: e.target.value })}
                        className="w-full px-3 py-2 border border-black/15 rounded-md text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Introduction contact Investissement</label>
                      <textarea
                        rows={2}
                        required
                        value={settingsForm.investmentContactNote}
                        onChange={(e) => setSettingsForm({ ...settingsForm, investmentContactNote: e.target.value })}
                        className="w-full px-3 py-2 border border-black/15 rounded-md text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Notice légale pied de page</label>
                    <textarea
                      rows={2}
                      required
                      value={settingsForm.legalNotice}
                      onChange={(e) => setSettingsForm({ ...settingsForm, legalNotice: e.target.value })}
                      className="w-full px-3 py-2 border border-black/15 rounded-md text-xs"
                    />
                  </div>
                </form>
              )}

              {/* SECTION 10: AUDIT LOGS */}
              {activeSection === 'audit' && (
                <div className="border border-black/10 rounded-lg overflow-hidden bg-white">
                  <div className="bg-[#F4F4F4] px-5 py-3.5 border-b border-black/10 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#111111]" />
                      <h2 className="font-display text-sm font-bold">
                        Journal d’audit et traçabilité des opérations
                      </h2>
                    </div>
                    <span className="font-mono text-xs text-[#8A8A8A]">
                      {overview.auditLogs.length} événement(s)
                    </span>
                  </div>
                  {overview.auditLogs.length === 0 ? (
                    <p className="p-8 text-xs text-[#8A8A8A]">Aucun événement enregistré dans les journaux d’audit.</p>
                  ) : (
                    <div className="divide-y divide-black/10 text-xs font-mono">
                      {overview.auditLogs.map((log) => (
                        <div key={log.id} className="px-5 py-3 flex items-center justify-between gap-4">
                          <span className="font-medium text-[#111111]">
                            {log.action} · {log.target_table ?? 'système'}
                          </span>
                          <span className="text-[#8A8A8A] text-[11px]">
                            {new Date(log.created_at).toLocaleString('fr-FR')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
