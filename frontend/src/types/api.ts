export interface Utilisateur {
  id: number;
  langue_id: number;
  nom: string;
  prenom: string;
  email: string;
  telephone: string;
  adresse: string;
  ville: string;
  code_postal: string;
  pays: string;
  photo_profil: string;
  actif: boolean;
  email_verifie: boolean;
  tutoriel_vu: boolean;
  stripe_customer_id: string;
  onesignal_player_id: string;
  date_inscription?: string;
  derniere_connexion?: string | null;
  roles?: string[];
}

export interface RoleApi {
  id?: number;
  nom?: string;
  description?: string;
}

export interface LoginPayload {
  email: string;
  mot_de_passe: string;
}

export interface RegisterPayload {
  nom: string;
  prenom: string;
  email: string;
  mot_de_passe: string;
  telephone: string;
  type_utilisateur: "particulier" | "professionnel";
}

export interface LoginResponse {
  token: string;
  user?: Utilisateur;
}

export interface Langue {
  id: number;
  code: string;
  nom: string;
  actif: boolean;
  created_at?: string;
}

export interface I18nDictionaryResponse {
  code: string;
  translations: Record<string, string>;
}

export interface MessageResponse {
  message: string;
  simulated?: boolean;
  paiement_id?: number;
}

export interface MailPayload {
  subject: string;
  body: string;
}

export interface CatalogueService {
  id: number;
  fournisseur_id?: number | null;
  fournisseur?: Utilisateur | null;
  nom: string;
  description: string;
  type: string;
  prix_ht?: number | null;
  taux_tva: number;
  actif: boolean;
  created_at: string;
}

export interface CatalogueServicePayload {
  nom: string;
  description: string;
  type: string;
  prix_ht?: number;
  taux_tva?: number;
  actif?: boolean;
}

export interface ReferenceOption {
  code: string;
  label: string;
}

export interface TypeEvenement {
  id: number;
  nom: string;
}

export interface ReferencesResponse {
  types_evenements: TypeEvenement[];
  sites: ReferenceOption[];
  evenement_statuts: ReferenceOption[];
  catalogue_types: ReferenceOption[];
  annonce_types: ReferenceOption[];
  annonce_statuts: ReferenceOption[];
  conseil_types: ReferenceOption[];
  forum_statuts: ReferenceOption[];
  demande_depot_decisions: ReferenceOption[];
}

export interface ReservationResponse extends MessageResponse {
  commande_id: number;
  paiement_id: number;
  statut: string;
}

export interface CheckoutSessionResponse extends MessageResponse {
  checkout_url?: string;
  session_id?: string;
}

export interface DocumentItem {
  id: number;
  utilisateur_id?: number | null;
  type: string;
  reference_type: string;
  reference_id?: number | null;
  nom: string;
  chemin_pdf: string;
  created_at: string;
}

export interface PaiementSummary {
  id: number;
  utilisateur_id: number;
  utilisateur: string;
  commande_id?: number | null;
  montant_ht: number;
  taux_tva: number;
  montant_ttc: number;
  type: string;
  statut: string;
  description: string;
  created_at: string;
}

export interface ContratSummary {
  id: number;
  type: string;
  titre: string;
  montant_ht?: number | null;
  statut: string;
  created_at: string;
}

export interface PubliciteSummary {
  id: number;
  titre: string;
  type: string;
  statut: string;
  budget_mensuel?: number | null;
  created_at: string;
}

export interface BusinessSummary {
  abonnement: string;
  commission: string;
  paiements: PaiementSummary[];
  revenus_dus: ProReceivableSummary[];
  contrats: ContratSummary[];
  publicites: PubliciteSummary[];
  documents: DocumentItem[];
}

export interface ProReceivableSummary {
  paiement_id: number;
  service_id: number;
  service: string;
  client: string;
  montant_ttc: number;
  commission_rate: number;
  montant_du: number;
  statut: string;
  created_at: string;
}

export interface Conseil {
  id: number;
  auteur_id: number;
  titre: string;
  contenu: string;
  type: string;
  image: string;
  statut: string;
  nb_vues: number;
  created_at: string;
  updated_at: string;
}

export interface ConseilPayload {
  titre: string;
  contenu: string;
  type: string;
  image?: string;
  statut?: string;
}

export interface Annonce {
  id: number;
  utilisateur_id: number;
  objet_id?: number | null;
  photos?: PhotoObjet[];
  titre: string;
  description: string;
  type: string;
  prix_ht?: number | null;
  statut: string;
  motif_refus: string;
  qr_code_path: string;
  validee_par?: number | null;
  validee_le?: string | null;
  date_expiration?: string | null;
  nb_vues: number;
  created_at: string;
  updated_at: string;
}

export interface AnnoncePayload {
  titre: string;
  description: string;
  type: string;
  prix_ht?: number;
  images?: File[];
}

export interface PhotoObjet {
  id: number;
  objet_id: number;
  chemin: string;
  principale: boolean;
  created_at: string;
}

export interface Conteneur {
  id: number;
  site_id: number;
  code_unique: string;
  nom: string;
  capacite_max?: number | null;
  localisation_precise: string;
  actif: boolean;
  boxes?: ConteneurBox[];
  boxes_disponibles: number;
  boxes_occupees: number;
  created_at: string;
}

export interface ConteneurBox {
  id: number;
  conteneur_id: number;
  code: string;
  statut: string;
  actif: boolean;
  created_at: string;
  updated_at: string;
}

export interface ConteneurPayload {
  nom: string;
  site_id?: number;
  localisation_precise: string;
  capacite_max?: number;
  nombre_boxes: number;
  actif?: boolean;
}

export interface BoxPayload {
  code?: string;
  actif?: boolean;
}

export interface DemandeDepot {
  id: number;
  utilisateur_id: number;
  objet_id?: number | null;
  conteneur_id?: number | null;
  box_id?: number | null;
  description_objet: string;
  statut: string;
  decision_check: string;
  motif_refus: string;
  code_barcode: string;
  code_ouverture: string;
  code_ouverture_expire?: string | null;
  code_ouverture_utilise?: string | null;
  code_barcode_scanne_le?: string | null;
  validee_par?: number | null;
  validee_le?: string | null;
  date_depot?: string | null;
  date_recuperation?: string | null;
  recupere_par?: number | null;
  created_at: string;
}

export interface DemandeDepotPayload {
  description_objet: string;
  objet_id?: number;
  conteneur_id?: number;
  box_id?: number;
}

export interface ValidationDemandePayload {
  decision: string;
  motif?: string;
}

export interface ValidationDemandeResponse extends MessageResponse {
  code_barcode?: string;
  code_ouverture?: string;
  expire_le?: string;
}

export interface ScanBarcodePayload {
  code_barcode: string;
}

export interface ForumCategory {
  id: number;
  nom: string;
  description: string;
  ordre: number;
  actif: boolean;
}

export interface ForumSubject {
  id: number;
  categorie_id: number;
  categorie: string;
  auteur_id: number;
  auteur: string;
  titre: string;
  statut: string;
  nb_vues: number;
  messages: number;
  signales: number;
  created_at: string;
}

export interface ForumMessage {
  id: number;
  sujet_id: number;
  auteur_id: number;
  auteur: string;
  contenu: string;
  signale: boolean;
  supprime: boolean;
  created_at: string;
  updated_at: string;
}

export interface ForumSubjectPayload {
  categorie_id?: number;
  titre: string;
  contenu: string;
}

export interface ForumCategoryPayload {
  nom: string;
  description?: string;
  ordre?: number;
  actif?: boolean;
}

export interface ForumMessagePayload {
  contenu: string;
}

export interface ForumThreadResponse {
  sujet: {
    id: number;
    categorie_id: number;
    auteur_id: number;
    titre: string;
    statut: string;
    nb_vues: number;
    created_at: string;
  };
  messages: ForumMessage[];
}

export interface Evenement {
  id: number;
  createur_id: number;
  valideur_id?: number | null;
  type_id: number;
  site_id?: number | null;
  salle_id?: number | null;
  titre: string;
  description: string;
  prix_ht: number;
  taux_tva: number;
  capacite_max?: number | null;
  date_debut: string;
  date_fin: string;
  en_ligne: boolean;
  lien_visio: string;
  image: string;
  statut: string;
  valide_le?: string | null;
  places_occupees: number;
  places_restantes?: number | null;
  created_at: string;
  updated_at: string;
}

export interface EvenementPayload {
  type_id: number;
  site_id?: number;
  salle_id?: number;
  titre: string;
  description: string;
  prix_ht: number;
  capacite_max?: number;
  date_debut: string;
  date_fin: string;
  en_ligne: boolean;
  lien_visio: string;
}

export interface EvenementCreateResponse extends MessageResponse {
  evenement: Evenement;
}

export interface InscriptionEvenement {
  id: number;
  utilisateur_id: number;
  evenement_id: number;
  evenement?: Evenement;
  ligne_commande_id?: number | null;
  statut: string;
  date_inscription?: string;
}

export interface ProjetUpcycling {
  id: number;
  utilisateur_id: number;
  titre: string;
  description: string;
  statut: string;
  impact_co2_kg: number;
  kg_dechets_valorises: number;
  upcycling_score: number;
  mise_en_avant: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProjetPayload {
  titre: string;
  description: string;
  impact_co2_kg?: number;
  kg_dechets_valorises?: number;
}

export interface ProjetCreateResponse extends MessageResponse {
  projet: ProjetUpcycling;
  score: number;
}

export interface EtapeProjet {
  id: number;
  projet_id: number;
  ordre: number;
  titre: string;
  description: string;
  date_etape?: string | null;
  created_at: string;
}

export interface EtapePayload {
  ordre: number;
  titre: string;
  description: string;
}

export interface UpcyclingScore {
  id: number;
  utilisateur_id: number;
  projet_id?: number | null;
  demande_depot_id?: number | null;
  type_action: string;
  points: number;
  kg_dechets_evites: number;
  co2_economise_kg: number;
  created_at: string;
}

export interface MonScoreResponse {
  upcycling_score: number;
  kg_dechets_evites: number;
  co2_economise_kg: number;
  historique: UpcyclingScore[];
}

export interface Notification {
  id: number;
  utilisateur_id: number;
  titre: string;
  message: string;
  type: string;
  lu: boolean;
  onesignal_id: string;
  created_at: string;
}

export interface NotificationsResponse {
  notifications: Notification[];
  non_lues: number;
}

export interface ProfilPayload {
  nom: string;
  prenom: string;
  telephone: string;
  adresse: string;
  ville: string;
  code_postal: string;
  pays: string;
}
