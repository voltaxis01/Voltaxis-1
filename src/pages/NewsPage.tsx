import { useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { VehicleImage } from '../components/VehicleImage';

interface BlogArticle {
  id: string;
  title: string;
  region: 'US' | 'FR';
  regionLabel: string;
  category: 'Véhicules' | 'Recharge & Réseau' | 'Énergie' | 'IA & Robotaxi';
  publishedAt: string;
  readTime: string;
  summary: string;
  imageUrl: string;
  paragraphs: string[];
  keyFigure: string;
  ctaLabel: string;
  ctaTo: string;
}

const BLOG_ARTICLES: BlogArticle[] = [
  {
    id: 'us-robotaxi-fsd-network',
    title: 'Robotaxi, Cybercab & FSD Supervisée : accélération aux États-Unis avant l’expansion européenne',
    region: 'US',
    regionLabel: 'États-Unis (Principal)',
    category: 'IA & Robotaxi',
    publishedAt: 'Décembre 2026',
    readTime: '4 min de lecture',
    summary:
      'Depuis Austin (Texas) et la Californie, les déploiements de flottes autonomes basées sur la vision pure et le calcul Cortex entraînent une nouvelle ère pour la mobilité électrique.',
    imageUrl: '/assets/aistudio/FSD-Ride-Along-Tile-Desktop_ab543759.jpg',
    keyFigure: '7+ milliards de kilomètres de conduite supervisée accumulés',
    paragraphs: [
      'Aux États-Unis — notre marché prioritaire — Tesla continue d’étendre le réseau de conduite autonome sur HW4 grâce aux grappes d’entraînement de Giga Texas. Chaque mise à jour neuronale unifie la conduite urbaine, la gestion des carrefours complexes et le stationnement autonome sans recourir au LiDAR.',
      'Le Cybercab sans volant et les Model Y autonomes servent de fer de lance aux services Robotaxi à Austin et dans la baie de San Francisco, ouvrant parallèlement la voie à l’homologation progressive de la FSD Supervisée en France et au sein de l’Union européenne.',
      'Les propriétaires équipés peuvent dès aujourd’hui activer la licence logicielle FSD Supervisée sur leur véhicule neuf ou d’occasion certifiée.',
    ],
    ctaLabel: 'Activer FSD Supervisée dans la boutique',
    ctaTo: '/accessoires?category=software_tech',
  },
  {
    id: 'us-supercharger-80k-v4',
    title: 'Plus de 80 000 Superchargeurs dans le monde : le standard NACS US et le V4 jusqu’à 500 kW',
    region: 'US',
    regionLabel: 'États-Unis & Global',
    category: 'Recharge & Réseau',
    publishedAt: 'Février 2026',
    readTime: '3 min de lecture',
    summary:
      'Adopté comme standard SAE J3400 en Amérique du Nord et déployé en Europe avec câbles longs CCS2, le Superchargeur V4 réduit les temps d’arrêt sous les 15 minutes.',
    imageUrl: '/src/assets/images/supercharger_v4_cutout_1797065745055.jpg',
    keyFigure: '80 000+ bornes mondiales · 28 500+ aux États-Unis · 1 900+ en France',
    paragraphs: [
      'L’architecture Superchargeur V4 marque un tournant décisif : avec des armoires délivrant jusqu’à 325 kW aux véhicules particuliers et jusqu’à 500 kW sur les architectures 800V comme le Cybertruck et le Roadster, la recharge longue distance devient quasi instantanée.',
      'Aux États-Unis, le connecteur NACS (SAE J3400) est désormais universel sur l’ensemble des autoroutes inter-États (I-5, I-10, I-95), complété par des stations solaires autonomes couplées au stockage Megapack.',
      'En France, les stations V4 déployées le long des axes A6, A7, A10 et en Île-de-France offrent le paiement direct par carte ou application pour tous les conducteurs électriques.',
    ],
    ctaLabel: 'Explorer la page Recharge & Simulateur',
    ctaTo: '/recharge',
  },
  {
    id: 'us-megapack-lathrop-grid',
    title: 'Megapack & Cap du million de Powerwalls : stabiliser les réseaux électriques aux États-Unis et en Europe',
    region: 'US',
    regionLabel: 'États-Unis · Giga Nevada & Lathrop',
    category: 'Énergie',
    publishedAt: 'Janvier 2026',
    readTime: '4 min de lecture',
    summary:
      'Avec plus d’un million de Powerwalls installés et une production record de Megapacks à Lathrop en Californie, la division Énergie affiche la plus forte croissance du groupe.',
    imageUrl: '/assets/aistudio/Homepage-Card-Megapack-Desktop-v2_4094425c.jpg',
    keyFigure: '1 000 000+ Powerwalls installés · 5 MWh par Megapack',
    paragraphs: [
      'Les centrales virtuelles (VPP) en Californie et au Texas démontrent que des dizaines de milliers de foyers équipés de Powerwall 3 peuvent réinjecter des mégawatts critiques lors des pics climatiques, tout en rémunérant les particuliers.',
      'À l’échelle utilitaire, chaque Megapack (3,9 à 5 MWh) remplace les centrales à gaz de pointe grâce au pilotage algorithmique temps réel Autobidder.',
      'Powerwall 3 intègre désormais directement un onduleur solaire multi-MPPT simplifiant l’installation résidentielle aux États-Unis comme en France.',
    ],
    ctaLabel: 'Découvrir Powerwall 3 & Megapack',
    ctaTo: '/recharge#energie',
  },
  {
    id: 'fr-new-model-y-juniper',
    title: 'Nouveau Model Y « Juniper » & Model Y Performance : design repensé, silence 360° et jusqu’à 622 km WLTP',
    region: 'FR',
    regionLabel: 'France & Europe',
    category: 'Véhicules',
    publishedAt: 'Novembre 2026',
    readTime: '5 min de lecture',
    summary:
      'Produit à Gigafactory Berlin pour l’Europe et aux États-Unis pour l’Amérique du Nord, le nouveau Model Y redéfinit le SUV électrique de référence.',
    imageUrl: '/assets/aistudio/Homepage-Card-Model-Y-Desktop-EMEA_37397de3.jpg',
    keyFigure: '622 km WLTP · Dès 33 390 € avec aides France · Dès $44,990 US',
    paragraphs: [
      'Avec son nouveau bandeau lumineux arrière continu, sa face avant affinée inspirée du Cybercab et du Cybertruck, et un châssis recalibré, le Model Y « Juniper » offre un confort de roulage et un silence acoustique en net progrès.',
      'À bord, les passagers arrière bénéficient d’un écran tactile dédié, de sièges ventilés à l’avant et d’une connectivité améliorée pour les longs voyages.',
      'En France, le Model Y Propulsion est accessible avec bonus de reprise Tesla de 4 000 € et prime CEE « Coup de pouce » de 3 600 €.',
    ],
    ctaLabel: 'Configurer le Model Y « Juniper »',
    ctaTo: '/vehicules/model-y',
  },
  {
    id: 'fr-model-3-ultra-red-owners',
    title: 'Témoignages en France : traverser les Alpes et l’hiver avec la Model 3 Highland (702 km WLTP)',
    region: 'FR',
    regionLabel: 'France',
    category: 'Véhicules',
    publishedAt: 'Octobre 2026',
    readTime: '3 min de lecture',
    summary:
      'Retours d’expérience de conducteurs français sur les trajets autoroutiers hivernaux, le préconditionnement batterie et l’efficience record de la Model 3 Grande Autonomie.',
    imageUrl: '/assets/aistudio/Homepage-Promo-Model-3-EMEA-LHD-Desktop_51d52efc.jpg',
    keyFigure: '12,5 kWh / 100 km · Jusqu’à 702 km WLTP en cycle mixte',
    paragraphs: [
      'Grâce à sa pompe à chaleur de série et au planificateur d’itinéraire embarqué, la Model 3 Highland préconditionne automatiquement sa batterie à l’approche des Superchargeurs de Savoie ou d’Auvergne.',
      'Les propriétaires soulignent le maintien de la stabilité énergétique par températures négatives et l’accès direct aux quelque 1 900 bornes rapides réparties sur l’ensemble des corridors français.',
    ],
    ctaLabel: 'Découvrir la Model 3 Highland',
    ctaTo: '/vehicules/model-3',
  },
  {
    id: 'us-fr-supercharger-whitelabel',
    title: 'Supercharger for Business : déployer des bornes en marque blanche sur vos sites commerciaux',
    region: 'US',
    regionLabel: 'États-Unis & France',
    category: 'Recharge & Réseau',
    publishedAt: 'Septembre 2026',
    readTime: '4 min de lecture',
    summary:
      'Hôtels, foncières, stations-service et entreprises peuvent désormais acquérir des bornes ultra-rapides sous leur propre identité avec maintenance Tesla clé en main.',
    imageUrl: '/src/assets/images/supercharger_whitelabel_cutout_1797065744931.jpg',
    keyFigure: 'Disponibilité réseau certifiée > 99,9 % · Gestion tarifaire libre',
    paragraphs: [
      'L’offre Superchargeur en marque blanche permet aux propriétaires fonciers aux États-Unis comme en France d’être pleinement propriétaires des actifs de recharge tout en déléguant la supervision logicielle, la gestion des pannes et la facturation.',
      'C’est une source directe de trafic qualifié et de revenus récurrents sans nécessiter d’équipe technique dédiée.',
    ],
    ctaLabel: 'Demander une offre B2B Marque Blanche',
    ctaTo: '/recharge#marque-blanche',
  },
];

export function NewsPage() {
  const [regionFilter, setRegionFilter] = useState<'ALL' | 'US' | 'FR'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [activeArticle, setActiveArticle] = useState<BlogArticle | null>(null);

  const filteredArticles = useMemo(() => {
    return BLOG_ARTICLES.filter((a) => {
      const regionOk = regionFilter === 'ALL' || a.region === regionFilter;
      const catOk = categoryFilter === 'ALL' || a.category === categoryFilter;
      return regionOk && catOk;
    });
  }, [regionFilter, categoryFilter]);

  const leadStory = filteredArticles[0] ?? null;
  const secondaryStories = filteredArticles.slice(1);

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-12 space-y-10">
      {/* Editorial Header */}
      <header className="border-b border-black/10 pb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2">
          <p className="text-xs text-[#8A8A8A]">
            Actualités Écosystème Tesla · Priorité États-Unis &amp; France (tesla.com/fr_fr/blog)
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight">
            Actualités, Innovation &amp; Déploiements
          </h1>
          <p className="text-sm text-[#111111]/75 max-w-2xl leading-relaxed">
            Suivez les annonces majeures aux États-Unis (Robotaxi, Giga Texas, NACS, Megapack) et en France
            (Model Y Juniper, Superchargeurs V4, retours clients et offres d’acquisition).
          </p>
        </div>

        <a
          href="https://www.tesla.com/fr_fr/blog"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-black/15 rounded-md hover:border-black whitespace-nowrap shrink-0"
        >
          <span>Source officielle tesla.com/fr_fr/blog</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </header>

      {/* Filter Bar (Region US first + Categories) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 bg-[#F4F4F4] rounded-lg border border-black/5">
          {[
            { id: 'ALL', label: 'Toutes les actualités' },
            { id: 'US', label: '1. États-Unis (Principal)' },
            { id: 'FR', label: '2. France & Europe' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRegionFilter(tab.id as 'ALL' | 'US' | 'FR')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                regionFilter === tab.id
                  ? 'bg-white text-[#111111] shadow-sm'
                  : 'text-[#8A8A8A] hover:text-[#111111]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'Véhicules', 'Recharge & Réseau', 'Énergie', 'IA & Robotaxi'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-[#111111] text-white'
                  : 'bg-[#F4F4F4] text-[#8A8A8A] hover:text-[#111111]'
              }`}
            >
              {cat === 'ALL' ? 'Toutes thématiques' : cat}
            </button>
          ))}
        </div>
      </div>

      {!leadStory ? (
        <p className="py-12 text-center text-sm text-[#8A8A8A]">
          Aucun article ne correspond à ces filtres.
        </p>
      ) : (
        <>
          {/* Lead Story (3-tier salience hierarchy) */}
          <article className="border border-black/10 rounded-lg overflow-hidden bg-white grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 bg-[#111111] min-h-[280px]">
              <VehicleImage
                src={leadStory.imageUrl}
                alt={leadStory.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-5 p-7 md:p-9 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#8A8A8A]">
                  <span className="font-semibold text-[#111111]">{leadStory.regionLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{leadStory.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{leadStory.publishedAt}</span>
                  <span aria-hidden="true">·</span>
                  <span>{leadStory.readTime}</span>
                </div>
                <h2 className="font-display text-2xl font-bold tracking-tight leading-snug">
                  {leadStory.title}
                </h2>
                <p className="text-sm text-[#111111]/75 leading-relaxed">{leadStory.summary}</p>
                <p className="text-xs font-mono text-[#111111] pt-1">{leadStory.keyFigure}</p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveArticle(leadStory)}
                  className="px-5 py-2.5 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] transition-colors"
                >
                  Lire l’article complet
                </button>
                <Link
                  to={leadStory.ctaTo}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E82127] hover:underline"
                >
                  <span>{leadStory.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </article>

          {/* Secondary Features Grid */}
          {secondaryStories.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {secondaryStories.map((art) => (
                <article
                  key={art.id}
                  className="border border-black/10 rounded-lg overflow-hidden bg-white flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[16/10] bg-[#F4F4F4] overflow-hidden">
                      <VehicleImage
                        src={art.imageUrl}
                        alt={art.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#8A8A8A]">
                        <span className="font-medium text-[#111111]">{art.regionLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{art.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{art.publishedAt}</span>
                      </div>
                      <h3 className="font-display text-lg font-bold leading-snug text-[#111111]">
                        {art.title}
                      </h3>
                      <p className="text-xs text-[#111111]/75 leading-relaxed">{art.summary}</p>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-3 border-t border-black/10 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#8A8A8A]">{art.readTime}</span>
                    <button
                      type="button"
                      onClick={() => setActiveArticle(art)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#111111] hover:text-[#E82127] transition-colors"
                    >
                      <span>Lire la suite</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* Full Article Reader Modal */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 md:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={activeArticle.title}
        >
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-black/10 px-6 py-4 flex items-center justify-between gap-4">
              <div className="text-xs text-[#8A8A8A] truncate">
                {activeArticle.regionLabel} · {activeArticle.category} · {activeArticle.publishedAt}
              </div>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="Fermer l’article"
                className="w-9 h-9 rounded-md hover:bg-[#F4F4F4] inline-flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="aspect-[16/9] bg-[#111111] overflow-hidden">
              <VehicleImage
                src={activeArticle.imageUrl}
                alt={activeArticle.title}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-6 md:p-8 space-y-5">
              <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight leading-tight">
                {activeArticle.title}
              </h2>
              <p className="text-xs font-mono text-[#111111] bg-[#F4F4F4] px-3.5 py-2.5 rounded-md border border-black/10">
                Point clé : {activeArticle.keyFigure}
              </p>
              <div className="space-y-4 text-sm md:text-base text-[#111111]/85 leading-relaxed max-w-prose">
                {activeArticle.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
              <div className="pt-4 border-t border-black/10 flex flex-wrap items-center justify-between gap-3">
                <Link
                  to={activeArticle.ctaTo}
                  onClick={() => setActiveArticle(null)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20]"
                >
                  <span>{activeArticle.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => setActiveArticle(null)}
                  className="px-4 py-2 text-xs font-medium border border-black/15 rounded-md hover:border-black"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
