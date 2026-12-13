import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  Car,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileText,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  QrCode,
  RefreshCw,
  Shield,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { convertEurCents, formatMoneyCents, formatOrderStatus } from '../utils/format';
import { estimateEthFromEurCents, isValidEvmAddress, sendEthPaymentViaMetaMask } from '../utils/metamask';

interface SavedConfigRow {
  id: string;
  label: string;
  total_price_cents: number;
  created_at: string;
  snapshot_json?: { modelName?: string; variantName?: string; quoteNumber?: string };
}

interface OrderHistoryRow {
  id: string;
  previous_status: string | null;
  new_status: string;
  reason: string | null;
  created_at: string;
}

interface OrderRow {
  id: string;
  order_number: string;
  order_type: string;
  total_cents: number;
  paid_cents: number;
  status: any;
  created_at: string;
  history?: OrderHistoryRow[];
}

interface PaymentRow {
  id: string;
  order_id: string | null;
  provider: string;
  amount_cents: number;
  status: string;
  tx_hash?: string | null;
  wallet_address?: string | null;
  crypto_amount?: string | null;
  token_symbol?: string | null;
  created_at: string;
  validated_at?: string | null;
}

interface InstallmentRow {
  id: string;
  plan_id: string;
  sequence_number: number;
  installment_label: string;
  due_date: string;
  amount_cents: number;
  paid_cents: number;
  status: 'scheduled' | 'pending_validation' | 'paid' | 'overdue' | 'cancelled';
  tx_hash?: string | null;
  crypto_amount?: string | null;
}

interface PlanRow {
  id: string;
  plan_number: string;
  vehicle_label: string;
  contract_price_cents: number;
  initial_deposit_cents: number;
  paid_total_cents: number;
  frequency: string;
  installments_count: number;
  status: string;
  installments?: InstallmentRow[];
}

interface TicketRow {
  id: string;
  ticket_number: string;
  subject: string;
  status: string;
  created_at: string;
}

export type AccountSectionKey =
  | 'overview'
  | 'orders'
  | 'plans'
  | 'payments'
  | 'configs'
  | 'tickets'
  | 'invest'
  | 'security'
  | 'privacy';

interface AccountNavGroup {
  groupTitle: string;
  items: {
    key: AccountSectionKey;
    label: string;
    icon: typeof LayoutDashboard;
    description: string;
    badge?: (data: { orders: OrderRow[]; plans: PlanRow[]; payments: PaymentRow[] }) => string | null;
  }[];
}

const ACCOUNT_NAV_GROUPS: AccountNavGroup[] = [
  {
    groupTitle: 'Pilotage & Véhicule',
    items: [
      {
        key: 'overview',
        label: 'Vue Synthétique',
        icon: LayoutDashboard,
        description: 'Synthèse globale de votre dossier, progression du véhicule et prochaines échéances.',
      },
      {
        key: 'orders',
        label: 'Suivi de Commande',
        icon: ShoppingBag,
        description: 'Parcours en 15 étapes : du sourcing fournisseur à la livraison de votre Tesla.',
        badge: (d) => (d.orders.length > 0 ? String(d.orders.length) : null),
      },
      {
        key: 'plans',
        label: 'Échéancier MY TESLA PLAN',
        icon: CalendarClock,
        description: 'Calendrier des versements par acompte, solde restant et règlement MetaMask.',
        badge: (d) => (d.plans.length > 0 ? String(d.plans.length) : null),
      },
    ],
  },
  {
    groupTitle: 'Finances & Documents',
    items: [
      {
        key: 'payments',
        label: 'Paiements MetaMask',
        icon: Wallet,
        description: 'Historique des transactions certifiées et horodatées.',
        badge: (d) => (d.payments.length > 0 ? String(d.payments.length) : null),
      },
      {
        key: 'configs',
        label: 'Devis & Configurations',
        icon: Car,
        description: 'Configurations de modèles et options sauvegardées depuis le configurateur.',
      },
      {
        key: 'tickets',
        label: 'Assistance & Support',
        icon: FileText,
        description: 'Suivi de vos demandes écrites et échanges avec notre équipe dédiée.',
      },
    ],
  },
  {
    groupTitle: 'Espace Marchés',
    items: [
      {
        key: 'invest',
        label: 'Marchés TSLA & SpaceX',
        icon: TrendingUp,
        description: 'Suivi documentaire NASDAQ et accompagnement personnalisé WhatsApp/E-mail.',
      },
    ],
  },
  {
    groupTitle: 'Sécurité & Données',
    items: [
      {
        key: 'security',
        label: 'Sécurité & 2FA (TOTP)',
        icon: ShieldCheck,
        description: 'Protection renforcée par authentification forte TOTP (Google Authenticator).',
      },
      {
        key: 'privacy',
        label: 'Confidentialité & RGPD',
        icon: Lock,
        description: 'Exportation portable de vos données et gestion de vos consentements.',
      },
    ],
  },
];

function formatPlanStatus(status: string): string {
  const map: Record<string, string> = {
    pending_initial_payment: '1er acompte en attente validation',
    active: 'Plan actif en cours',
    delayed: 'Échéance en retard',
    suspended: 'Suspendu',
    completed: 'Soldé à 100 %',
    cancelled: 'Annulé',
    refunded: 'Remboursé',
  };
  return map[status] ?? status;
}

function formatInstallmentStatus(status: string): string {
  const map: Record<string, string> = {
    scheduled: 'À régler',
    pending_validation: 'Vérification du règlement en cours',
    paid: 'Confirmée & Payée',
    overdue: 'En retard',
    cancelled: 'Annulée',
  };
  return map[status] ?? status;
}

export function AccountPage() {
  const {
    user,
    accessToken,
    authLoading,
    setSessionToken,
    refreshUser,
    logout,
    currency,
    language,
    t,
    siteSettings,
    showToast,
    openConsentModal,
  } = usePlatform();

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect') || '';
  const safeRedirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : null;
  const currentTab = (searchParams.get('tab') as AccountSectionKey) || 'overview';
  const [activeSection, setActiveSection] = useState<AccountSectionKey>(currentTab);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Authentication form state (for non-connected visitors)
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [residenceCountry, setResidenceCountry] = useState<'FR' | 'US' | 'BJ'>('FR');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  // Account dashboard data
  const [configs, setConfigs] = useState<SavedConfigRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [refreshingDashboard, setRefreshingDashboard] = useState(false);
  const [payingInstId, setPayingInstId] = useState<string | null>(null);

  const [mfaQrUri, setMfaQrUri] = useState<string | null>(null);
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);

  useEffect(() => {
    const tabFromUrl = searchParams.get('tab') as AccountSectionKey;
    if (tabFromUrl && tabFromUrl !== activeSection) {
      setActiveSection(tabFromUrl);
    }
  }, [searchParams]);

  function switchSection(sectionKey: AccountSectionKey) {
    setActiveSection(sectionKey);
    setSearchParams({ tab: sectionKey });
    setMobileMenuOpen(false);
  }

  const loadAccountCommerce = useCallback(async () => {
    if (!user) return;
    setRefreshingDashboard(true);
    try {
      const headers: Record<string, string> = {};
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const res = await fetch('/api/v1/account/commerce', { headers });
      if (!res.ok) return;
      const d = await res.json();
      setConfigs(d.configurations ?? []);
      setOrders(d.orders ?? []);
      setPlans(d.acquisitionPlans ?? []);
      setPayments(d.payments ?? []);
      setTickets(d.tickets ?? []);
    } finally {
      setRefreshingDashboard(false);
    }
  }, [user, accessToken]);

  useEffect(() => {
    if (!user) return;
    void loadAccountCommerce();
    const timer = setInterval(() => {
      void loadAccountCommerce();
    }, 12000);
    return () => clearInterval(timer);
  }, [user, loadAccountCommerce]);

  async function handlePayInstallment(planId: string, inst: InstallmentRow) {
    if (!user) return;
    if (!isValidEvmAddress(siteSettings.cryptoWalletAddress || '')) {
      showToast('Le règlement crypto est en cours d’initialisation. Contactez le support.');
      return;
    }

    setPayingInstId(inst.id);
    try {
      const receipt = await sendEthPaymentViaMetaMask({
        toAddress: siteSettings.cryptoWalletAddress,
        eurCents: inst.amount_cents,
        ethEurRate: siteSettings.cryptoEthEurRate || 3200,
      });

      const idempotencyKey = `inst_${inst.id.slice(0, 8)}_${Date.now()}`;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const res = await fetch(`/api/v1/acquisition-plans/${planId}/installments/${inst.id}/pay-crypto`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          idempotencyKey,
          txHash: receipt.txHash,
          walletAddress: receipt.walletAddress,
          networkChainId: receipt.chainId,
          cryptoAmount: receipt.cryptoAmount,
          tokenSymbol: receipt.tokenSymbol,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Échec lors de l’enregistrement du versement.');
        return;
      }

      showToast(`${inst.installment_label} transmise via MetaMask. Vérification du règlement en cours.`);
      await loadAccountCommerce();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Transaction MetaMask annulée.');
    } finally {
      setPayingInstId(null);
    }
  }

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);

    if (mode === 'register' && !acceptedTerms) {
      setAuthError('Vous devez accepter la politique RGPD et les conditions d’utilisation.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/v1/auth/login' : '/api/v1/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { email, password, fullName, residenceCountry, acceptedTerms: true };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentification refusée.');
        return;
      }

      if (data.requiresEmailVerification) {
        setAuthInfo('Compte créé avec succès. Vérifiez votre boîte de messagerie pour confirmer votre adresse.');
        return;
      }

      if (data.accessToken) {
        setSessionToken(data.accessToken);
        await refreshUser(data.accessToken);
        showToast(mode === 'login' ? 'Connexion réussie.' : 'Compte créé et connecté.');
        if (safeRedirect) {
          navigate(safeRedirect, { replace: true });
        }
      }
    } catch {
      setAuthError('Erreur réseau lors de la communication sécurisée.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEnrollMfa() {
    const headers: Record<string, string> = {};
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    const res = await fetch('/api/v1/auth/mfa/enroll', { method: 'POST', headers });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Activation MFA indisponible.');
      return;
    }
    setMfaQrUri(data.totp?.qr_code ?? null);
    setMfaSecret(data.totp?.secret ?? null);
  }

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20">
        <div className="h-64 bg-[#F4F4F4] rounded-lg animate-pulse" />
      </div>
    );
  }

  // Non-connected visitors: clean auth portal
  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-6 py-14 space-y-6">
        <div>
          <p className="text-xs font-medium text-[#8A8A8A]">Espace client unifié · Connexion sécurisée</p>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">
            {mode === 'login' ? 'Connexion au compte VoltAxis' : 'Créer un compte client'}
          </h1>
          <p className="text-xs text-[#8A8A8A] mt-2">
            Espace personnel sécurisé avec accès direct à vos commandes, vos échéanciers et votre suivi d’acquisition.
          </p>
          {safeRedirect && (
            <div className="mt-4 p-3.5 rounded-md border border-[#E82127]/25 bg-[#E82127]/5 text-xs text-[#111111] flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#E82127] shrink-0 mt-0.5" />
              <span>
                Veuillez vous connecter ou créer votre compte avant d’ajouter un produit au panier ou d’accéder aux
                modes et options de paiement. Vous serez redirigé automatiquement après connexion.
              </span>
            </div>
          )}
        </div>

        <div className="flex border-b border-black/10 text-sm font-medium">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setAuthError(null);
            }}
            className={`px-4 py-2.5 border-b-2 ${
              mode === 'login' ? 'border-[#E82127] text-[#111111]' : 'border-transparent text-[#8A8A8A]'
            }`}
          >
            {t('account.login')}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setAuthError(null);
            }}
            className={`px-4 py-2.5 border-b-2 ${
              mode === 'register' ? 'border-[#E82127] text-[#111111]' : 'border-transparent text-[#8A8A8A]'
            }`}
          >
            {t('account.register')}
          </button>
        </div>

        <form onSubmit={handleAuthSubmit} className="space-y-4 border border-black/10 rounded-lg p-6 bg-white">
          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="acc-fullname" className="block text-xs font-medium mb-1">
                  Nom complet
                </label>
                <input
                  id="acc-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-black/15 rounded-md text-sm"
                  placeholder="Camille Laurent"
                />
              </div>
              <div>
                <label htmlFor="acc-country" className="block text-xs font-medium mb-1">
                  Pays de résidence fiscale / livraison
                </label>
                <select
                  id="acc-country"
                  value={residenceCountry}
                  onChange={(e) => setResidenceCountry(e.target.value as 'FR' | 'US' | 'BJ')}
                  className="w-full px-3 py-2 border border-black/15 rounded-md text-sm bg-white"
                >
                  <option value="FR">France (FR · EUR TTC)</option>
                  <option value="US">États-Unis (US · USD)</option>
                  <option value="BJ">Bénin (BJ · XOF)</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label htmlFor="acc-email" className="block text-xs font-medium mb-1">
              Adresse e-mail
            </label>
            <input
              id="acc-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-black/15 rounded-md text-sm"
              placeholder="vous@exemple.fr"
            />
          </div>

          <div>
            <label htmlFor="acc-password" className="block text-xs font-medium mb-1">
              Mot de passe {mode === 'register' && '(8 caractères minimum)'}
            </label>
            <input
              id="acc-password"
              type="password"
              required
              minLength={mode === 'register' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-black/15 rounded-md text-sm"
            />
          </div>

          {mode === 'register' && (
            <label className="flex items-start gap-2.5 text-xs text-[#111111]/80 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 accent-[#111111]"
              />
              <span>
                J’accepte les conditions commerciales et le traitement de mes données conformément à la{' '}
                <Link to="/mentions-legales" className="underline font-medium text-[#111111]">
                  politique RGPD
                </Link>{' '}
                (droit d’accès, rectification, portabilité et suppression).
              </span>
            </label>
          )}

          {authError && <p className="text-xs text-[#DC2626] font-medium">{authError}</p>}
          {authInfo && <p className="text-xs text-[#16A34A] font-medium">{authInfo}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 bg-[#111111] text-white text-sm font-semibold rounded-md hover:bg-[#1C1C1C] transition-colors disabled:opacity-50"
          >
            {submitting
              ? 'Vérification...'
              : mode === 'login'
                ? 'Se connecter'
                : 'Créer mon compte'}
          </button>
        </form>
      </div>
    );
  }

  // Active section metadata
  const currentSectionMeta =
    ACCOUNT_NAV_GROUPS.flatMap((g) => g.items).find((item) => item.key === activeSection) ||
    ACCOUNT_NAV_GROUPS[0].items[0];

  // Global metrics summary
  const totalPaidEurCents = plans.reduce((acc, p) => acc + p.paid_total_cents, 0);
  const totalContractEurCents = plans.reduce((acc, p) => acc + p.contract_price_cents, 0);
  const activePlan = plans[0] ?? null;
  const nextScheduledInstallment = activePlan
    ? (activePlan.installments ?? []).find((inst) => inst.status === 'scheduled' || inst.status === 'overdue')
    : null;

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
            <div className="w-7 h-7 bg-[#E82127] text-white rounded flex items-center justify-center font-bold text-xs">
              VA
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-sm tracking-tight text-[#111111]">
                  Mon Espace VoltAxis
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#F4F4F4] text-[#8A8A8A] rounded border border-black/10">
                  {user.profile?.residence_country ?? 'FR'}
                </span>
              </div>
              <p className="text-[11px] text-[#8A8A8A] hidden sm:block truncate max-w-sm">
                {user.profile?.full_name || user.email}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => void loadAccountCommerce()}
            disabled={refreshingDashboard}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-black/15 rounded-md hover:bg-[#F4F4F4] transition-colors"
            title="Rafraîchir mes données"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingDashboard ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{t('account.refresh')}</span>
          </button>

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#111111] text-white rounded-md hover:bg-[#1C1C1C] transition-colors"
          >
            <LogOut className="w-3 h-3 opacity-80" />
            <span className="hidden sm:inline">{t('account.logout')}</span>
          </button>
        </div>
      </div>

      {/* Two-Column Layout with Fixed Left Sidebar */}
      <div className="max-w-[1600px] mx-auto flex flex-col lg:flex-row">
        {/* Left Sidebar */}
        <aside
          className={`lg:w-72 shrink-0 bg-white border-r border-black/10 flex flex-col lg:min-h-[calc(100vh-57px)] lg:sticky lg:top-[57px] ${
            mobileMenuOpen ? 'block' : 'hidden lg:flex'
          }`}
        >
          {/* User Profile Summary */}
          <div className="p-4 border-b border-black/10 space-y-2 bg-[#FAFAFA]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#8A8A8A]">
                Compte Client Actif
              </span>
              <span className="w-2 h-2 rounded-full bg-[#16A34A]" title="Connecté" />
            </div>
            <p className="text-xs font-bold text-[#111111] truncate">
              {user.profile?.full_name || 'Client VoltAxis'}
            </p>
            <p className="text-[11px] font-mono text-[#8A8A8A] truncate">{user.email}</p>

            {user.roles.length > 0 && (
              <div className="pt-2 border-t border-black/10 flex items-center justify-between">
                <span className="text-[10px] font-mono px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded font-medium">
                  Accès Opérateur
                </span>
                <Link
                  to="/admin"
                  className="text-[11px] font-semibold text-[#111111] hover:text-[#E82127] underline flex items-center gap-1"
                >
                  <span>Console /admin</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            )}
          </div>

          {/* Grouped Sidebar Navigation */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-5">
            {ACCOUNT_NAV_GROUPS.map((group) => (
              <div key={group.groupTitle} className="space-y-1">
                <p className="px-3 text-[10px] font-mono uppercase tracking-wider text-[#8A8A8A]">
                  {group.groupTitle}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isSelected = activeSection === item.key;
                    const badgeText = item.badge ? item.badge({ orders, plans, payments }) : null;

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

                        {badgeText && (
                          <span
                            className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded shrink-0 ml-1.5 ${
                              isSelected
                                ? 'bg-white/20 text-white'
                                : 'bg-[#F4F4F4] text-[#111111] border border-black/10'
                            }`}
                          >
                            {badgeText}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          {/* Sidebar Footer Link to internal admin if staff */}
          {user.roles.length > 0 && (
            <div className="p-3 border-t border-black/10 bg-[#FAFAFA]">
              <Link
                to="/admin"
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-[#111111] text-white rounded-md hover:bg-[#1C1C1C] transition-colors"
              >
                <Shield className="w-3.5 h-3.5 text-[#E82127]" />
                <span>Console de Gestion Interne</span>
              </Link>
            </div>
          )}
        </aside>

        {/* Right Main Content Workspace */}
        <main className="flex-1 p-4 sm:p-8 lg:p-10 min-w-0">
          {/* Breadcrumb Header */}
          <div className="border-b border-black/10 pb-5 mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#8A8A8A] mb-1">
                <span>Mon Espace Client</span>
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
          </div>

          {/* MFA Activation Banner if generated */}
          {mfaQrUri && (
            <div className="border border-black/15 bg-white rounded-lg p-5 mb-8 flex flex-col sm:flex-row items-start sm:items-center gap-6 shadow-sm">
              <img
                src={mfaQrUri}
                alt="QR Code MFA TOTP"
                className="w-32 h-32 bg-white p-2 rounded border border-black/10 shrink-0"
              />
              <div className="text-xs space-y-1.5">
                <p className="font-bold text-sm text-[#111111]">
                  Authentification forte multi-facteurs (TOTP) prête
                </p>
                <p className="text-[#8A8A8A] leading-relaxed">
                  Scannez ce QR Code dans votre application d’authentification (Google Authenticator, 1Password, Authy).
                </p>
                {mfaSecret && (
                  <p className="font-mono text-[#111111] font-semibold bg-[#F4F4F4] px-2.5 py-1 rounded inline-block">
                    Clé secrète de secours : {mfaSecret}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* SECTION 1: OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-8">
              {/* Summary Metrics Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
                <div className="border border-black/10 rounded-lg p-5 bg-white space-y-1">
                  <p className="text-xs text-[#8A8A8A] font-sans">Commandes actives</p>
                  <p className="text-2xl font-bold text-[#111111]">{orders.length}</p>
                  <p className="text-[11px] text-[#8A8A8A] font-sans">Véhicules et accessoires</p>
                </div>
                <div className="border border-black/10 rounded-lg p-5 bg-white space-y-1">
                  <p className="text-xs text-[#8A8A8A] font-sans">Plans d’acquisition</p>
                  <p className="text-2xl font-bold text-[#16A34A]">{plans.length}</p>
                  <p className="text-[11px] text-[#8A8A8A] font-sans">MY TESLA PLAN en cours</p>
                </div>
                <div className="border border-black/10 rounded-lg p-5 bg-white space-y-1">
                  <p className="text-xs text-[#8A8A8A] font-sans">Total payé validé</p>
                  <p className="text-2xl font-bold text-[#111111]">
                    {formatMoneyCents(convertEurCents(totalPaidEurCents, currency), currency, language)}
                  </p>
                  <p className="text-[11px] text-[#8A8A8A] font-sans">Sur vos contrats</p>
                </div>
                <div className="border border-black/10 rounded-lg p-5 bg-white space-y-1">
                  <p className="text-xs text-[#8A8A8A] font-sans">Transactions MetaMask</p>
                  <p className="text-2xl font-bold text-[#111111]">{payments.length}</p>
                  <p className="text-[11px] text-[#8A8A8A] font-sans">Vérifiées on-chain</p>
                </div>
              </div>

              {/* Active Plan Progress Hero */}
              {activePlan ? (
                <div className="border border-black/10 rounded-lg overflow-hidden bg-white">
                  <div className="bg-[#F4F4F4] p-6 border-b border-black/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <span className="text-xs font-mono font-semibold text-[#8A8A8A]">
                        {activePlan.plan_number} · {formatPlanStatus(activePlan.status)}
                      </span>
                      <h2 className="font-display text-xl font-bold mt-1">{activePlan.vehicle_label}</h2>
                    </div>

                    {nextScheduledInstallment && (
                      <div className="flex items-center gap-3">
                        <div className="text-right font-mono text-xs">
                          <p className="text-[#8A8A8A] font-sans">Prochaine échéance ({nextScheduledInstallment.due_date})</p>
                          <p className="text-base font-bold text-[#E82127]">
                            {formatMoneyCents(
                              convertEurCents(nextScheduledInstallment.amount_cents, currency),
                              currency,
                              language,
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={payingInstId === nextScheduledInstallment.id}
                          onClick={() => void handlePayInstallment(activePlan.id, nextScheduledInstallment)}
                          className="px-4 py-2 bg-[#E82127] text-white text-xs font-semibold rounded hover:bg-[#c81b20] transition-colors disabled:opacity-50 flex items-center gap-1.5"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>{payingInstId === nextScheduledInstallment.id ? 'Paiement...' : 'Régler'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="p-6 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#111111]">Progression du règlement du véhicule</span>
                      <span className="font-mono font-bold">
                        {activePlan.contract_price_cents > 0
                          ? Math.min(
                              100,
                              Math.round((activePlan.paid_total_cents / activePlan.contract_price_cents) * 100),
                            )
                          : 0}{' '}
                        %
                      </span>
                    </div>
                    <div className="w-full h-3 bg-[#F4F4F4] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#16A34A] transition-all duration-300"
                        style={{
                          width: `${
                            activePlan.contract_price_cents > 0
                              ? Math.min(
                                  100,
                                  Math.round((activePlan.paid_total_cents / activePlan.contract_price_cents) * 100),
                                )
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="border border-black/10 rounded-lg p-8 bg-white text-center space-y-3">
                  <Car className="w-8 h-8 text-[#8A8A8A] mx-auto" />
                  <p className="font-bold text-base">Aucun plan d’acquisition actif</p>
                  <p className="text-xs text-[#8A8A8A] max-w-md mx-auto">
                    Configurez votre véhicule Tesla et choisissez MY TESLA PLAN pour régler votre véhicule par acomptes
                    échelonnés en crypto MetaMask.
                  </p>
                  <Link
                    to="/acquisition"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] transition-colors"
                  >
                    <span>Découvrir MY TESLA PLAN</span>
                    <ChevronRight className="w-3 h-3" />
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: ORDERS (15 Steps Tracking) */}
          {activeSection === 'orders' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold">Mes achats &amp; étapes de commande</h2>
                  <p className="text-xs text-[#8A8A8A]">
                    Suivez le cheminement de votre commande depuis l’acceptation jusqu’à la livraison finale.
                  </p>
                </div>
                <Link
                  to="/configurateur"
                  className="px-3.5 py-2 text-xs font-semibold bg-[#111111] text-white rounded-md hover:bg-[#1C1C1C]"
                >
                  Nouvelle configuration
                </Link>
              </div>

              {orders.length === 0 ? (
                <div className="border border-black/10 rounded-lg p-8 bg-white text-center space-y-2">
                  <ShoppingBag className="w-6 h-6 text-[#8A8A8A] mx-auto" />
                  <p className="text-xs text-[#8A8A8A]">Aucune commande enregistrée pour le moment.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {orders.map((ord) => (
                    <div key={ord.id} className="border border-black/10 rounded-lg p-6 bg-white space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/10 pb-4">
                        <div>
                          <p className="font-mono text-sm font-bold">{ord.order_number}</p>
                          <p className="text-xs text-[#111111] font-medium mt-0.5">
                            Étape actuelle :{' '}
                            <span className="text-[#E82127] font-semibold">
                              {formatOrderStatus(ord.status, language)}
                            </span>
                          </p>
                        </div>
                        <div className="text-right font-mono tabular-nums text-xs">
                          <p className="font-bold text-sm">
                            {formatMoneyCents(convertEurCents(ord.total_cents, currency), currency, language)}
                          </p>
                          <p className="text-[#16A34A] font-semibold mt-0.5">
                            Validé : {formatMoneyCents(convertEurCents(ord.paid_cents, currency), currency, language)}
                          </p>
                        </div>
                      </div>

                      {ord.history && ord.history.length > 0 && (
                        <div className="bg-[#FBFBFB] rounded-lg p-4 space-y-2 border border-black/5">
                          <p className="text-[11px] font-semibold text-[#8A8A8A] uppercase tracking-wider">
                            Historique des étapes franchies
                          </p>
                          <div className="space-y-1 text-xs">
                            {ord.history.map((h) => (
                              <div key={h.id} className="flex items-center gap-2">
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                                <span className="font-mono text-[#8A8A8A] text-[11px]">
                                  {new Date(h.created_at).toLocaleDateString('fr-FR')} :
                                </span>
                                <span className="font-medium text-[#111111]">
                                  {h.reason || formatOrderStatus(h.new_status as any, language)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: MY TESLA PLAN SCHEDULES */}
          {activeSection === 'plans' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold">Plans d’acquisition &amp; Reste de l’échéancier</h2>
                  <p className="text-xs text-[#8A8A8A]">
                    Chaque règlement effectué par MetaMask met automatiquement à jour votre progression.
                  </p>
                </div>
                <Link
                  to="/acquisition"
                  className="px-3.5 py-2 text-xs font-semibold bg-[#E82127] text-white rounded-md hover:bg-[#c81b20]"
                >
                  Nouveau plan d’acquisition
                </Link>
              </div>

              {plans.length === 0 ? (
                <div className="border border-black/10 rounded-lg p-8 bg-white text-center space-y-2">
                  <CalendarClock className="w-6 h-6 text-[#8A8A8A] mx-auto" />
                  <p className="text-xs text-[#8A8A8A]">
                    Aucun plan MY TESLA PLAN actif. Souscrivez un plan depuis la page Acquisition.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {plans.map((p) => {
                    const pct =
                      p.contract_price_cents > 0
                        ? Math.min(100, Math.round((p.paid_total_cents / p.contract_price_cents) * 100))
                        : 0;
                    const remainingCents = Math.max(0, p.contract_price_cents - p.paid_total_cents);
                    const nextScheduled = (p.installments ?? []).find(
                      (inst) => inst.status === 'scheduled' || inst.status === 'overdue',
                    );

                    return (
                      <div key={p.id} className="border border-black/10 rounded-lg overflow-hidden bg-white">
                        <div className="bg-[#F4F4F4] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-black/10">
                          <div>
                            <p className="font-mono text-xs text-[#8A8A8A]">
                              {p.plan_number} · {formatPlanStatus(p.status)}
                            </p>
                            <h3 className="font-display text-lg font-bold mt-0.5">{p.vehicle_label}</h3>
                          </div>
                          <div className="grid grid-cols-3 gap-6 text-right font-mono tabular-nums text-xs">
                            <div>
                              <p className="text-[#8A8A8A] font-sans">Payé validé</p>
                              <p className="text-sm font-bold text-[#16A34A]">
                                {formatMoneyCents(convertEurCents(p.paid_total_cents, currency), currency, language)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#8A8A8A] font-sans">Reste à régler</p>
                              <p className="text-sm font-bold text-[#E82127]">
                                {formatMoneyCents(convertEurCents(remainingCents, currency), currency, language)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#8A8A8A] font-sans">Avancement</p>
                              <p className="text-sm font-bold">{pct} %</p>
                            </div>
                          </div>
                        </div>

                        <div className="p-5 overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-black/10 text-[#8A8A8A]">
                              <tr>
                                <th className="py-2.5 pr-4 font-semibold">Étape / Échéance</th>
                                <th className="py-2.5 pr-4 font-semibold">Date</th>
                                <th className="py-2.5 pr-4 font-semibold text-right">Montant</th>
                                <th className="py-2.5 pr-4 font-semibold">Statut</th>
                                <th className="py-2.5 pr-4 font-semibold">Référence de règlement</th>
                                <th className="py-2 text-right font-semibold">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-black/5">
                              {(p.installments ?? []).map((inst) => {
                                const ethEst = estimateEthFromEurCents(
                                  inst.amount_cents,
                                  siteSettings.cryptoEthEurRate || 3200,
                                );
                                const isNextPayable = nextScheduled?.id === inst.id;
                                return (
                                  <tr key={inst.id}>
                                    <td className="py-3 pr-4 font-semibold">{inst.installment_label}</td>
                                    <td className="py-3 pr-4 font-mono">{inst.due_date}</td>
                                    <td className="py-3 pr-4 font-mono font-bold text-right tabular-nums">
                                      {formatMoneyCents(
                                        convertEurCents(inst.amount_cents, currency),
                                        currency,
                                        language,
                                      )}
                                    </td>
                                    <td className="py-3 pr-4">
                                      <span
                                        className={`font-semibold ${
                                          inst.status === 'paid'
                                            ? 'text-[#16A34A]'
                                            : inst.status === 'pending_validation'
                                              ? 'text-[#F59E0B]'
                                              : 'text-[#111111]'
                                        }`}
                                      >
                                        {formatInstallmentStatus(inst.status)}
                                      </span>
                                    </td>
                                    <td className="py-3 pr-4 font-mono text-[#8A8A8A]">
                                      {inst.tx_hash
                                        ? `${inst.tx_hash.slice(0, 10)}… (${inst.crypto_amount ?? ''})`
                                        : '—'}
                                    </td>
                                    <td className="py-3 text-right">
                                      {isNextPayable ? (
                                        <button
                                          type="button"
                                          disabled={payingInstId === inst.id}
                                          onClick={() => void handlePayInstallment(p.id, inst)}
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#E82127] text-white text-[11px] font-semibold rounded hover:bg-[#c81b20] disabled:opacity-50"
                                        >
                                          <Wallet className="w-3 h-3" />
                                          <span>
                                            {payingInstId === inst.id
                                              ? 'Signature...'
                                              : `Régler (${ethEst.ethAmountStr} ETH)`}
                                          </span>
                                        </button>
                                      ) : inst.status === 'paid' ? (
                                        <span className="font-mono text-[#16A34A] text-[11px]">Validé</span>
                                      ) : (
                                        <span className="text-[#8A8A8A] text-[11px]">Programmé</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION 4: PAYMENTS */}
          {activeSection === 'payments' && (
            <div className="space-y-6">
              <h2 className="font-display text-lg font-bold">Historique des transactions MetaMask</h2>
              {payments.length === 0 ? (
                <div className="border border-black/10 rounded-lg p-8 bg-white text-center space-y-2">
                  <Wallet className="w-6 h-6 text-[#8A8A8A] mx-auto" />
                  <p className="text-xs text-[#8A8A8A]">Aucune transaction crypto enregistrée sur votre compte.</p>
                </div>
              ) : (
                <div className="border border-black/10 rounded-lg overflow-hidden bg-white">
                  <div className="divide-y divide-black/10">
                    {payments.map((pay) => (
                      <div key={pay.id} className="p-5 flex items-start justify-between gap-4 text-xs">
                        <div className="space-y-1">
                          <p className="font-bold text-sm">
                            {pay.crypto_amount || formatMoneyCents(pay.amount_cents, 'EUR', language)} (
                            {pay.token_symbol || 'ETH'})
                          </p>
                          {pay.tx_hash && (
                            <p className="font-mono text-[11px] text-[#8A8A8A] break-all">
                              Référence de règlement : {pay.tx_hash}
                            </p>
                          )}
                          <p
                            className={`text-[11px] font-semibold ${
                              pay.status === 'confirmed' ? 'text-[#16A34A]' : 'text-[#F59E0B]'
                            }`}
                          >
                            {pay.status === 'confirmed'
                              ? 'Paiement vérifié et confirmé'
                              : 'Vérification du règlement en cours'}
                          </p>
                        </div>
                        <p className="font-mono font-bold tabular-nums text-sm shrink-0">
                          {formatMoneyCents(convertEurCents(pay.amount_cents, currency), currency, language)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 5: SAVED CONFIGS */}
          {activeSection === 'configs' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold">Configurations sauvegardées</h2>
                  <p className="text-xs text-[#8A8A8A]">
                    Retrouvez vos devis personnalisés créés dans le configurateur 2D.
                  </p>
                </div>
                <Link
                  to="/configurateur"
                  className="px-3.5 py-2 text-xs font-semibold bg-[#111111] text-white rounded-md hover:bg-[#1C1C1C]"
                >
                  Configurer un modèle
                </Link>
              </div>

              {configs.length === 0 ? (
                <div className="border border-black/10 rounded-lg p-8 bg-white text-center space-y-2">
                  <Car className="w-6 h-6 text-[#8A8A8A] mx-auto" />
                  <p className="text-xs text-[#8A8A8A]">Aucune configuration enregistrée pour le moment.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {configs.map((cfg) => (
                    <div key={cfg.id} className="border border-black/10 rounded-lg p-5 bg-white space-y-3">
                      <div>
                        <p className="font-bold text-sm">{cfg.label}</p>
                        <p className="text-xs text-[#8A8A8A] mt-0.5">
                          {cfg.snapshot_json?.modelName} — {cfg.snapshot_json?.variantName}
                        </p>
                      </div>
                      <p className="font-mono text-lg font-bold text-[#E82127] tabular-nums">
                        {formatMoneyCents(convertEurCents(cfg.total_price_cents, currency), currency, language)}
                      </p>
                      <Link
                        to="/configurateur"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#111111] hover:underline"
                      >
                        <span>Ouvrir dans le configurateur</span>
                        <ChevronRight className="w-3 h-3" />
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SECTION 6: TICKETS */}
          {activeSection === 'tickets' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold">Demandes d’assistance &amp; Support</h2>
                  <p className="text-xs text-[#8A8A8A]">Vos échanges écrits avec notre équipe d’accompagnement.</p>
                </div>
                <Link
                  to="/assistance"
                  className="px-3.5 py-2 text-xs font-semibold bg-[#111111] text-white rounded-md hover:bg-[#1C1C1C]"
                >
                  Ouvrir un ticket
                </Link>
              </div>

              {tickets.length === 0 ? (
                <div className="border border-black/10 rounded-lg p-8 bg-white text-center space-y-2">
                  <FileText className="w-6 h-6 text-[#8A8A8A] mx-auto" />
                  <p className="text-xs text-[#8A8A8A]">Aucun ticket d’assistance ouvert actuellement.</p>
                </div>
              ) : (
                <div className="border border-black/10 rounded-lg overflow-hidden bg-white divide-y divide-black/10">
                  {tickets.map((t) => (
                    <div key={t.id} className="p-4 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-sm">{t.subject}</p>
                        <p className="font-mono text-[#8A8A8A] mt-0.5">
                          Réf. {t.ticket_number} · Statut : {t.status}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-[#8A8A8A]">
                        {new Date(t.created_at).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SECTION 7: INVEST */}
          {activeSection === 'invest' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="border border-black/10 rounded-lg p-6 bg-white space-y-4">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-[#E82127]" />
                  <h2 className="font-display text-lg font-bold">Marchés Tesla (TSLA) &amp; SpaceX (SPCX)</h2>
                </div>
                <p className="text-xs text-[#8A8A8A] leading-relaxed">
                  Consultez en direct les cotations boursières, les indicateurs fondamentaux et l’évolution des
                  valorisations.
                </p>
                <Link
                  to="/investissement"
                  className="inline-flex items-center px-4 py-2 bg-[#111111] text-white text-xs font-semibold rounded hover:bg-[#1C1C1C]"
                >
                  Ouvrir les graphiques des marchés
                </Link>
              </div>

              <div className="border border-black/10 rounded-lg p-6 bg-white space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#16A34A]" />
                  <h2 className="font-display text-lg font-bold">Accompagnement personnalisé</h2>
                </div>
                <p className="text-xs text-[#8A8A8A] leading-relaxed">
                  Nos spécialistes répondent à vos questions par WhatsApp ou par e-mail direct :
                </p>
                <div className="text-xs font-mono space-y-1 text-[#111111] bg-[#FBFBFB] p-3 rounded border border-black/5">
                  <p>E-mail : {siteSettings.contactEmail}</p>
                  <p>WhatsApp : {siteSettings.whatsappNumber}</p>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 8: SECURITY */}
          {activeSection === 'security' && (
            <div className="border border-black/10 rounded-lg p-6 bg-white space-y-5">
              <div className="flex items-center justify-between border-b border-black/10 pb-4">
                <div>
                  <h2 className="font-display text-lg font-bold">Sécurité du compte &amp; Double Authentification</h2>
                  <p className="text-xs text-[#8A8A8A]">
                    Protégez vos commandes et paiements grâce au chiffrement TOTP multi-facteurs.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleEnrollMfa}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#111111] text-white text-xs font-semibold rounded hover:bg-[#1C1C1C]"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Activer MFA TOTP</span>
                </button>
              </div>

              <div className="text-xs text-[#8A8A8A] space-y-2">
                <p>
                  • Votre session est protégée par des jetons cryptographiques à durée limitée.
                </p>
                <p>
                  • Vos transactions MetaMask ne transmettent jamais votre clé privée ni vos phrases mnémoniques.
                </p>
              </div>
            </div>
          )}

          {/* SECTION 9: PRIVACY */}
          {activeSection === 'privacy' && (
            <div className="border border-black/10 rounded-lg p-6 bg-white space-y-5">
              <div className="border-b border-black/10 pb-4">
                <h2 className="font-display text-lg font-bold">Confidentialité &amp; Droits RGPD</h2>
                <p className="text-xs text-[#8A8A8A]">
                  Conformité stricte au Règlement Général sur la Protection des Données (UE 2016/679).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <Link
                  to="/mentions-legales#droits-rgpd"
                  className="px-4 py-2 bg-[#111111] text-white font-semibold rounded hover:bg-[#1C1C1C]"
                >
                  Télécharger l’archive de mes données personnelles
                </Link>
                <button
                  type="button"
                  onClick={openConsentModal}
                  className="px-4 py-2 border border-black/15 font-semibold rounded hover:bg-[#F4F4F4]"
                >
                  Gérer mes cookies
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
