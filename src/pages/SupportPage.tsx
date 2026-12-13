import { useState, type FormEvent } from 'react';
import { HelpCircle, Mail, MessageSquare, PhoneCall } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';

const FAQ_ITEMS = [
  {
    q: 'Quels sont les modes de paiement acceptés sur le site ?',
    a: 'Deux modes d’acquisition sont proposés pour vos véhicules et accessoires : 1) le paiement intégral (comptant), qui ajoute votre configuration et vos options au panier avant de valider le règlement sur la page commande ; 2) le paiement par acompte (MY TESLA PLAN), où vous consultez votre échéancier personnalisé et versez immédiatement votre premier acompte. Tous les règlements sur le site s’effectuent exclusivement en crypto-monnaie via MetaMask.',
  },
  {
    q: 'Le paiement par crypto-monnaie (MetaMask) est-il bien sécurisé sur le site ?',
    a: 'Oui. Le paiement via MetaMask est entièrement sécurisé sur le site : vos clés privées ne quittent jamais votre portefeuille personnel et aucune coordonnée bancaire n’est collectée ni conservée. Chaque règlement est approuvé directement par vous dans MetaMask, associé à un numéro de confirmation unique et vérifiable, protégé contre tout double prélèvement et confirmé automatiquement dans votre espace client.',
  },
  {
    q: 'Comment fonctionne le suivi de mes versements et de mon échéancier ?',
    a: 'Dès l’envoi de votre paiement intégral ou de votre premier acompte via MetaMask, votre dossier s’affiche dans votre tableau de bord client. Chaque règlement validé met à jour en temps réel votre montant payé, le reste de votre échéancier et l’avancement de la commande, avec possibilité de régler chaque prochaine échéance en un clic.',
  },
  {
    q: 'MY TESLA PLAN est-il un crédit bancaire ?',
    a: 'Non. MY TESLA PLAN est un programme d’acquisition progressive par versements affectés en crypto-monnaie, juridiquement distinct d’un crédit automobile ou d’un prêt bancaire, sans taux d’intérêt bancaire.',
  },
  {
    q: 'Un paiement ou un ordre boursier a-t-il lieu sur la partie Investissement ?',
    a: 'Oui. Bien que nous ne collections ni paiements ni ordres financiers directement sur la partie Investissement du site, toute transaction est initiée et finalisée par le biais de nos canaux sécurisés. Nous affichons les fluctuations des marchés Tesla (TSLA) et SpaceX (SPCX), et c’est via WhatsApp ou par e-mail que vous passez vos ordres et effectuez vos paiements auprès de nos conseillers.',
  },
  {
    q: 'VoltAxis est-elle une filiale officielle de Tesla Inc. ou de SpaceX ?',
    a: 'Non. VoltAxis est une entreprise indépendante spécialisée dans l’écosystème automobile Tesla en France et dans le suivi documentaire des marchés Tesla (TSLA) et SpaceX (SPCX).',
  },
  {
    q: 'Comment mes données personnelles (RGPD) et mes cookies sont-ils protégés ?',
    a: 'Vos données personnelles sont strictement protégées et cloisonnées conformément aux exigences du RGPD européen, sans aucune revente à des tiers ni collecte de carte bancaire grâce à MetaMask. Vous pouvez accepter, refuser ou personnaliser vos cookies à tout moment via « Gestion des cookies » en pied de page, et faire valoir l’ensemble de vos droits sur la page Confidentialité & RGPD.',
  },
];

export function SupportPage() {
  const { user, siteSettings, showToast, t } = usePlatform();
  const [email, setEmail] = useState(user?.email ?? '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<'low' | 'normal' | 'high'>('normal');
  const [submitting, setSubmitting] = useState(false);
  const [ticketRef, setTicketRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cleanWa = siteSettings.whatsappNumber.replace(/[^\d]/g, '');
  const whatsappUrl = `https://wa.me/${cleanWa}?text=${encodeURIComponent(siteSettings.whatsappPrefill)}`;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setTicketRef(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/v1/support/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, subject, message, priority }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Impossible d’enregistrer le ticket.');
        return;
      }
      setTicketRef(data.ticket?.ticket_number ?? 'TCK-FR');
      setSubject('');
      setMessage('');
      showToast('Votre demande d’assistance a bien été transmise à notre équipe.');
    } catch {
      setError('Erreur réseau lors de l’envoi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-12 space-y-12">
      <div className="border-b border-black/10 pb-8">
        <p className="text-xs font-medium text-[#8A8A8A]">{t('support.kicker')}</p>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight mt-1">
          {t('support.title')}
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
        <a
          href={`mailto:${siteSettings.contactEmail}`}
          className="border border-black/10 rounded-lg p-5 space-y-2 hover:border-black/40 transition-colors"
        >
          <Mail className="w-5 h-5 text-[#111111]" />
          <p className="font-semibold">Support e-mail dédié</p>
          <p className="text-xs text-[#8A8A8A] font-mono">{siteSettings.contactEmail}</p>
        </a>
        <div className="border border-black/10 rounded-lg p-5 space-y-2">
          <PhoneCall className="w-5 h-5 text-[#111111]" />
          <p className="font-semibold">Permanence téléphonique</p>
          <p className="text-xs text-[#8A8A8A]">
            {siteSettings.supportPhone} · {siteSettings.supportHours}
          </p>
        </div>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="border border-black/10 rounded-lg p-5 space-y-2 hover:border-black/40 transition-colors"
        >
          <MessageSquare className="w-5 h-5 text-[#16A34A]" />
          <p className="font-semibold">Écrire sur WhatsApp</p>
          <p className="text-xs text-[#8A8A8A] font-mono">{siteSettings.whatsappNumber}</p>
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5" />
            <h2 className="font-display text-xl font-bold">{t('support.faq_title')}</h2>
          </div>
          <div className="divide-y divide-black/10 border border-black/10 rounded-lg bg-white">
            {FAQ_ITEMS.map((item) => (
              <div key={item.q} className="p-5 space-y-1.5">
                <p className="font-semibold text-sm">{item.q}</p>
                <p className="text-xs text-[#8A8A8A] leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6">
          <form onSubmit={handleSubmit} className="border border-black/10 rounded-lg p-6 space-y-4 bg-[#F4F4F4]">
            <h2 className="font-display text-xl font-bold">{t('support.form_title')}</h2>

            <div>
              <label htmlFor="sup-email" className="block text-xs font-medium mb-1">
                E-mail de contact
              </label>
              <input
                id="sup-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-sm"
                placeholder="vous@exemple.fr"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="sup-subject" className="block text-xs font-medium mb-1">
                  Objet
                </label>
                <input
                  id="sup-subject"
                  type="text"
                  required
                  minLength={4}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-sm"
                  placeholder="Question sur un devis ou exercice RGPD"
                />
              </div>
              <div>
                <label htmlFor="sup-priority" className="block text-xs font-medium mb-1">
                  Priorité
                </label>
                <select
                  id="sup-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'low' | 'normal' | 'high')}
                  className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-sm"
                >
                  <option value="low">Basse</option>
                  <option value="normal">Normale</option>
                  <option value="high">Haute</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="sup-message" className="block text-xs font-medium mb-1">
                Message détaillé
              </label>
              <textarea
                id="sup-message"
                required
                minLength={10}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-sm"
                placeholder="Précisez votre demande..."
              />
            </div>

            {error && <p className="text-xs text-[#DC2626] font-medium">{error}</p>}
            {ticketRef && (
              <p className="text-xs text-[#16A34A] font-semibold">
                Ticket enregistré sous la référence <span className="font-mono">{ticketRef}</span>.
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] disabled:opacity-50"
            >
              {submitting ? 'Enregistrement...' : t('support.send')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
