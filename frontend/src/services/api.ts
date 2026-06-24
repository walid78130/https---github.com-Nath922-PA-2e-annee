import type {
  Annonce,
  AnnoncePayload,
  CatalogueService,
  CatalogueServicePayload,
  CheckoutSessionResponse,
  Conseil,
  ConseilPayload,
  Conteneur,
  ConteneurPayload,
  BoxPayload,
  BusinessSummary,
  DemandeDepot,
  DocumentItem,
  DemandeDepotPayload,
  EtapePayload,
  EtapeProjet,
  Evenement,
  EvenementCreateResponse,
  EvenementPayload,
  ForumCategory,
  ForumCategoryPayload,
  ForumMessagePayload,
  ForumSubject,
  ForumSubjectPayload,
  ForumThreadResponse,
  I18nDictionaryResponse,
  Langue,
  InscriptionEvenement,
  LoginPayload,
  LoginResponse,
  MailPayload,
  MessageResponse,
  MonScoreResponse,
  NotificationsResponse,
  PaiementSummary,
  ProfilPayload,
  ProjetCreateResponse,
  ProjetPayload,
  ProjetUpcycling,
  RegisterPayload,
  ReferenceOption,
  ReferencesResponse,
  ReservationResponse,
  ScanBarcodePayload,
  Utilisateur,
  ValidationDemandePayload,
  ValidationDemandeResponse,
} from "../types/api";
import { del, get, post, put } from "./http";

function buildAnnonceBody(payload: AnnoncePayload) {
  const formData = new FormData();
  formData.set("titre", payload.titre);
  formData.set("description", payload.description);
  formData.set("type", payload.type);

  if (payload.prix_ht !== undefined) {
    formData.set("prix_ht", String(payload.prix_ht));
  }

  payload.images?.forEach((image) => {
    formData.append("images", image);
  });

  return formData;
}

export const authApi = {
  login: (payload: LoginPayload) =>
    post<LoginResponse>("/auth/login", {
      auth: false,
      body: payload,
    }),
  register: (payload: RegisterPayload) =>
    post<MessageResponse>("/auth/register", {
      auth: false,
      body: payload,
    }),
  me: () => get<Utilisateur>("/auth/me"),
};

export const i18nApi = {
  listLanguages: () => get<Langue[]>("/i18n/langues", { auth: false }),
  getDictionary: (code: string) =>
    get<I18nDictionaryResponse>(`/i18n/${code}`, { auth: false }),
  updateUserLanguage: (code: string) =>
    put<MessageResponse>("/utilisateurs/langue", { body: { code } }),
};

export const referencesApi = {
  all: () => get<ReferencesResponse>("/references"),
  eventTypes: () => get<ReferencesResponse["types_evenements"]>("/references/types-evenements"),
  catalogueTypes: () => get<ReferenceOption[]>("/references/catalogue-types"),
  sites: () => get<ReferenceOption[]>("/references/sites"),
};

export const annoncesApi = {
  list: (filters?: { type?: string; statut?: string }) =>
    get<Annonce[]>("/annonces", { query: filters }),
  listAdmin: (filters?: { type?: string; statut?: string }) =>
    get<Annonce[]>("/admin/annonces", { query: filters }),
  getById: (id: number) => get<Annonce>(`/annonces/${id}`),
  create: (payload: AnnoncePayload) =>
    post<Annonce>("/annonces", { body: buildAnnonceBody(payload) }),
  reserve: (id: number) =>
    post<ReservationResponse>(`/annonces/${id}/reserver`),
  update: (id: number, payload: AnnoncePayload) =>
    put<Annonce>(`/annonces/${id}`, { body: buildAnnonceBody(payload) }),
  close: (id: number) => del<MessageResponse>(`/annonces/${id}`),
  validate: (id: number) =>
    put<MessageResponse>(`/admin/annonces/${id}/valider`),
  refuse: (id: number, motif_refus: string) =>
    put<MessageResponse>(`/admin/annonces/${id}/refuser`, {
      body: { motif_refus },
    }),
};

export const conteneursApi = {
  list: (filters?: { site_id?: string }) =>
    get<Conteneur[]>("/conteneurs", { query: filters }),
  create: (payload: ConteneurPayload) =>
    post<Conteneur>("/admin/conteneurs", { body: payload }),
  toggle: (id: number) =>
    put<MessageResponse>(`/admin/conteneurs/${id}/activer`),
  addBox: (id: number, payload: BoxPayload) =>
    post<MessageResponse>(`/admin/conteneurs/${id}/boxes`, { body: payload }),
  createRequest: (payload: DemandeDepotPayload) =>
    post<MessageResponse>("/conteneurs/demandes", { body: payload }),
  listMine: () => get<DemandeDepot[]>("/conteneurs/demandes"),
  listAll: (filters?: { statut?: string; site_id?: string }) =>
    get<DemandeDepot[]>("/conteneurs/demandes/toutes", { query: filters }),
  validateRequest: (id: number, payload: ValidationDemandePayload) =>
    put<ValidationDemandeResponse>(`/admin/conteneurs/demandes/${id}/valider`, {
      body: payload,
    }),
  scanBarcode: (id: number, payload: ScanBarcodePayload) =>
    put<MessageResponse>(`/conteneurs/demandes/${id}/scanner`, {
      body: payload,
    }),
};

export const evenementsApi = {
  list: (filters?: { type_id?: string; site_id?: string; statut?: string }) =>
    get<Evenement[]>("/evenements", { query: filters }),
  listAdmin: (filters?: { type_id?: string; site_id?: string; statut?: string }) =>
    get<Evenement[]>("/admin/evenements", { query: filters }),
  getById: (id: number) => get<Evenement>(`/evenements/${id}`),
  create: (payload: EvenementPayload) =>
    post<EvenementCreateResponse>("/evenements", { body: payload }),
  createAdmin: (payload: EvenementPayload) =>
    post<EvenementCreateResponse>("/admin/evenements", { body: payload }),
  validate: (id: number) =>
    put<MessageResponse>(`/admin/evenements/${id}/valider`),
  refuse: (id: number) =>
    put<MessageResponse>(`/admin/evenements/${id}/refuser`),
  delete: (id: number) =>
    del<MessageResponse>(`/admin/evenements/${id}`),
  ejectRegistration: (eventId: number, registrationId: number) =>
    del<MessageResponse>(`/admin/evenements/${eventId}/inscrits/${registrationId}`),
  register: (id: number) =>
    post<MessageResponse>(`/evenements/${id}/inscrire`),
  listRegistrations: (id: number) =>
    get<InscriptionEvenement[]>(`/evenements/${id}/inscrits`),
  listMineRegistrations: () =>
    get<InscriptionEvenement[]>("/evenements/mes-inscriptions"),
  cancelRegistration: (id: number) =>
    del<MessageResponse>(`/evenements/${id}/inscrire`),
};

export const projetsApi = {
  list: () => get<ProjetUpcycling[]>("/projets"),
  listAdmin: (filters?: { statut?: string }) =>
    get<ProjetUpcycling[]>("/admin/projets", { query: filters }),
  listMine: () => get<ProjetUpcycling[]>("/projets/mes-projets"),
  getById: (id: number) => get<ProjetUpcycling>(`/projets/${id}`),
  create: (payload: ProjetPayload) =>
    post<ProjetCreateResponse>("/projets", { body: payload }),
  update: (id: number, payload: ProjetPayload) =>
    put<ProjetUpcycling>(`/projets/${id}`, { body: payload }),
  publish: (id: number) =>
    put<MessageResponse>(`/projets/${id}/publier`),
  validate: (id: number) =>
    put<MessageResponse>(`/admin/projets/${id}/valider`),
  refuse: (id: number, motif: string) =>
    put<MessageResponse>(`/admin/projets/${id}/refuser`, { body: { motif } }),
  addStep: (id: number, payload: EtapePayload) =>
    post<EtapeProjet>(`/projets/${id}/etapes`, { body: payload }),
  listSteps: (id: number) => get<EtapeProjet[]>(`/projets/${id}/etapes`),
};

export const scoreApi = {
  getMine: () => get<MonScoreResponse>("/scores/mon-score"),
};

export const profileApi = {
  get: () => get<Utilisateur>("/utilisateurs/profil"),
  update: (payload: ProfilPayload) =>
    put<MessageResponse>("/utilisateurs/profil", { body: payload }),
  markTutorialSeen: () =>
    put<MessageResponse>("/utilisateurs/tutoriel-vu"),
};

export const catalogueApi = {
  list: (filters?: { type?: string }) =>
    get<CatalogueService[]>("/catalogue", { query: filters }),
  reserve: (id: number) =>
    post<ReservationResponse>(`/catalogue/${id}/reserver`),
  create: (payload: CatalogueServicePayload) =>
    post<CatalogueService>("/catalogue", { body: payload }),
  toggle: (id: number) =>
    put<MessageResponse>(`/admin/catalogue/${id}/activer`),
  delete: (id: number) =>
    del<MessageResponse>(`/admin/catalogue/${id}`),
};

export const documentsApi = {
  list: (filters?: { type?: string }) => get<DocumentItem[]>("/documents", { query: filters }),
};

export const businessApi = {
  summary: () => get<BusinessSummary>("/business/summary"),
  startCheckout: (id: number) =>
    post<CheckoutSessionResponse>(`/paiements/${id}/checkout`),
};

export const paiementsApi = {
  list: () => get<PaiementSummary[]>("/paiements"),
  startCheckout: (id: number) =>
    post<CheckoutSessionResponse>(`/paiements/${id}/checkout`),
  startGroupCheckout: (paiement_ids: number[]) =>
    post<CheckoutSessionResponse>("/paiements/checkout-groupe", {
      body: { paiement_ids },
    }),
  syncStripeSession: (session_id: string) =>
    post<MessageResponse>("/paiements/stripe/sync", { body: { session_id } }),
  cancel: (id: number) =>
    put<MessageResponse>(`/paiements/${id}/annuler`),
};

export const forumsApi = {
  categories: () => get<ForumCategory[]>("/forums/categories"),
  createCategory: (payload: ForumCategoryPayload) =>
    post<ForumCategory>("/admin/forums/categories", { body: payload }),
  subjects: (filters?: { categorie_id?: string; statut?: string }) =>
    get<ForumSubject[]>("/forums/sujets", { query: filters }),
  createSubject: (payload: ForumSubjectPayload) =>
    post<ForumSubject>("/forums/sujets", { body: payload }),
  thread: (id: number) => get<ForumThreadResponse>(`/forums/sujets/${id}/messages`),
  addMessage: (id: number, payload: ForumMessagePayload) =>
    post<MessageResponse>(`/forums/sujets/${id}/messages`, { body: payload }),
  reportMessage: (id: number) =>
    put<MessageResponse>(`/forums/messages/${id}/signaler`),
  moderateMessage: (id: number, action: "masquer" | "restaurer") =>
    put<MessageResponse>(`/forums/messages/${id}/moderer`, { body: { action } }),
  updateSubjectStatus: (id: number, statut: string) =>
    put<MessageResponse>(`/forums/sujets/${id}/statut`, { body: { statut } }),
};

export const conseilsApi = {
  list: (filters?: { statut?: string; type?: string }) =>
    get<Conseil[]>("/conseils", { query: filters }),
  getById: (id: number) => get<Conseil>(`/conseils/${id}`),
  create: (payload: ConseilPayload) =>
    post<Conseil>("/conseils", { body: payload }),
  update: (id: number, payload: ConseilPayload) =>
    put<Conseil>(`/admin/conseils/${id}`, { body: payload }),
  publish: (id: number) =>
    put<MessageResponse>(`/admin/conseils/${id}/publier`),
  archive: (id: number) =>
    put<MessageResponse>(`/admin/conseils/${id}/archiver`),
  delete: (id: number) =>
    del<MessageResponse>(`/admin/conseils/${id}`),
};

export const notificationsApi = {
  list: () => get<NotificationsResponse>("/utilisateurs/notifications"),
  markRead: (id: number) =>
    put<MessageResponse>(`/utilisateurs/notifications/${id}/lire`),
  markAllRead: () =>
    put<MessageResponse>("/utilisateurs/notifications/tout-lire"),
};

export const adminApi = {
  listUsers: (filters?: { actif?: string; search?: string; role?: string }) =>
    get<Utilisateur[]>("/admin/utilisateurs", { query: filters }),
  toggleUser: (id: number) =>
    put<MessageResponse>(`/admin/utilisateurs/${id}/activer`),
  sendMailToUser: (id: number, payload: MailPayload) =>
    post<MessageResponse>(`/admin/utilisateurs/${id}/mail`, { body: payload }),
};
