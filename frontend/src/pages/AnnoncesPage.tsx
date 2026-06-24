import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import EmptyState from "../components/EmptyState";
import FormField from "../components/FormField";
import PageHeader from "../components/PageHeader";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../hooks/useAuth";
import {
  formatCurrency,
  formatDateTime,
  parseOptionalFloat,
} from "../lib/format";
import { annoncesApi, paiementsApi, referencesApi } from "../services/api";
import { buildAssetUrl, extractErrorMessage } from "../services/http";
import type { Annonce, ReferenceOption } from "../types/api";
import { isMemberRole } from "../lib/permissions";

const emptyForm = {
  titre: "",
  description: "",
  type: "",
  prix_ht: "",
};

export default function AnnoncesPage() {
  const { user, isAdmin, hasRole } = useAuth();
  const [searchParams] = useSearchParams();
  const canCreateAndEdit = !isAdmin && isMemberRole(hasRole);
  const canModerate = isAdmin;
  const isProfessional = hasRole("professionnel") || hasRole("artisan");
  const [annonces, setAnnonces] = useState<Annonce[]>([]);
  const [selectedAnnonce, setSelectedAnnonce] = useState<Annonce | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [filters, setFilters] = useState({ type: "", statut: "" });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reservingId, setReservingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [annonceTypes, setAnnonceTypes] = useState<ReferenceOption[]>([]);
  const [annonceStatuses, setAnnonceStatuses] = useState<ReferenceOption[]>([]);

  useEffect(() => {
    loadAnnonces();
  }, []);

  useEffect(() => {
    const annonceId = Number(searchParams.get("annonce_id"));
    if (annonceId > 0) {
      handleInspect(annonceId);
    }
  }, [searchParams]);

  async function loadAnnonces(nextFilters = filters) {
    setLoading(true);
    setError(null);

    try {
      const data = isAdmin
        ? await annoncesApi.listAdmin(nextFilters)
        : await annoncesApi.list(nextFilters);
      setAnnonces(data);
      const refs = await referencesApi.all().catch(() => null);
      if (refs) {
        setAnnonceTypes(refs.annonce_types);
        setAnnonceStatuses(refs.annonce_statuts);
        if (!form.type && refs.annonce_types[0]?.code) {
          setForm((current) => ({ ...current, type: current.type || refs.annonce_types[0].code }));
        }
      }
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const prixHT = parseOptionalFloat(form.prix_ht);

    if (!form.type) {
      setError("Choisis un type d'annonce.");
      return;
    }

    if (form.type === "vente" && (!prixHT || prixHT <= 0)) {
      setError("Le prix HT est obligatoire pour une vente et doit être supérieur à 0.");
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        titre: form.titre.trim(),
        description: form.description.trim(),
        type: form.type,
        prix_ht: form.type === "vente" ? prixHT : undefined,
        images: imageFiles,
      };

      if (editingId) {
        await annoncesApi.update(editingId, payload);
        setNotice("Annonce mise a jour. Elle repasse en validation admin si elle etait deja publiee.");
      } else {
        await annoncesApi.create(payload);
        setNotice("Annonce envoyee a l'administration. Elle sera publiee apres validation.");
      }

      setForm(emptyForm);
      setImageFiles([]);
      setEditingId(null);
      await loadAnnonces();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleInspect(id: number) {
    setError(null);

    try {
      const annonce = await annoncesApi.getById(id);
      setSelectedAnnonce(annonce);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleEdit(id: number) {
    setError(null);

    try {
      const annonce = await annoncesApi.getById(id);
      setSelectedAnnonce(annonce);
      setEditingId(annonce.id);
      setForm({
        titre: annonce.titre,
        description: annonce.description,
        type: annonce.type === "vente" ? "vente" : "don",
        prix_ht: annonce.prix_ht?.toString() || "",
      });
      setImageFiles([]);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleValidate(id: number) {
    setError(null);
    setNotice(null);

    try {
      const response = await annoncesApi.validate(id);
      setNotice(response.message);
      await loadAnnonces();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleRefuse(id: number) {
    const motif = window.prompt("Motif de refus transmis au client :");
    if (!motif?.trim()) {
      return;
    }

    setError(null);
    setNotice(null);

    try {
      const response = await annoncesApi.refuse(id, motif.trim());
      setNotice(response.message);
      await loadAnnonces();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleClose(id: number) {
    setError(null);
    setNotice(null);

    try {
      const response = await annoncesApi.close(id);
      setNotice(response.message);
      if (selectedAnnonce?.id === id) {
        setSelectedAnnonce(null);
      }
      await loadAnnonces();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleReserve(annonce: Annonce) {
    setError(null);
    setNotice(null);
    setReservingId(annonce.id);

    try {
      const response = await annoncesApi.reserve(annonce.id);
      if (response.paiement_id) {
        const checkout = await paiementsApi.startCheckout(response.paiement_id);
        if (checkout.checkout_url) {
          window.location.assign(checkout.checkout_url);
          return;
        }
        setNotice(checkout.message || response.message);
      } else {
        setNotice(response.message);
      }
      await loadAnnonces();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setReservingId(null);
    }
  }

  function isOwner(annonce: Annonce) {
    return annonce.utilisateur_id === user?.id;
  }

  function canReserve(annonce: Annonce) {
    return !isAdmin && annonce.statut === "validee" && !isOwner(annonce);
  }

  function annonceImage(annonce: Annonce) {
    return annonce.photos?.[0]?.chemin ? buildAssetUrl(annonce.photos[0].chemin) : null;
  }

  function typeLabel(type: string) {
    return annonceTypes.find((item) => item.code === type)?.label || type;
  }

  const totalAnnonces = annonces.length;
  const publishedCount = annonces.filter((annonce) => annonce.statut === "validee").length;
  const pendingCount = annonces.filter((annonce) => annonce.statut === "en_attente").length;
  const donationCount = annonces.filter((annonce) => annonce.type === "don").length;
  const detailAnnonce = selectedAnnonce || annonces[0] || null;
  const pageCopy = isProfessional
    ? {
        title: "Annonces matieres",
        description: "Publiez et pilotez les lots, dons ou ventes issus de votre activite.",
        composerTitle: "Publier une annonce matiere",
        composerEditTitle: "Mettre a jour l'annonce",
        empty: "Publie une premiere annonce matiere ou ajuste les filtres.",
        marketplace: "Offres disponibles",
        submit: "Envoyer l'annonce pour validation",
        placeholder: "Ex: Lot de bois recupere atelier",
        descriptionPlaceholder: "Matiere, quantite, etat, conditions de retrait professionnel...",
      }
    : {
        title: "Mes annonces",
        description: "Deposez, suivez et gerez vos objets en don ou en vente.",
        composerTitle: "Deposer un objet",
        composerEditTitle: "Mettre a jour l'annonce",
        empty: "Depose une premiere annonce ou ajuste les filtres.",
        marketplace: "Annonces disponibles",
        submit: "Envoyer pour validation",
        placeholder: "Ex: Chaise bois a renover",
        descriptionPlaceholder: "Etat, dimensions, matiere, conditions de retrait...",
      };

  if (!isAdmin) {
    return (
      <>
        <PageHeader
          title={pageCopy.title}
          description={pageCopy.description}
          actions={
            <button className="button button--ghost" type="button" onClick={() => loadAnnonces()}>
              Recharger
            </button>
          }
        />

        {notice ? <p className="banner banner--success">{notice}</p> : null}
        {error ? <p className="banner banner--error">{error}</p> : null}

        <div className="client-annonces">
          <section className="client-annonces__summary" aria-label="Resume des annonces">
            <div>
              <span>Total</span>
              <strong>{totalAnnonces}</strong>
            </div>
            <div>
              <span>Publiees</span>
              <strong>{publishedCount}</strong>
            </div>
            <div>
              <span>En attente</span>
              <strong>{pendingCount}</strong>
            </div>
            <div>
              <span>Dons</span>
              <strong>{donationCount}</strong>
            </div>
          </section>

          {canCreateAndEdit || editingId ? (
            <section className="client-annonces__composer">
              <div className="client-annonces__section-head">
                <div>
                  <p className="client-annonces__eyebrow">
                    {editingId ? "Modification" : "Nouvelle annonce"}
                  </p>
                  <h2>{editingId ? pageCopy.composerEditTitle : pageCopy.composerTitle}</h2>
                </div>
                {editingId ? <StatusBadge value="edition" /> : <StatusBadge value="validation_admin" />}
              </div>

              <form className="client-annonce-form" onSubmit={handleSubmit}>
                <div className="client-annonce-form__grid">
                  <FormField label="Titre" htmlFor="annonce-titre-client">
                    <input
                      id="annonce-titre-client"
                      className="input"
                      value={form.titre}
                      placeholder={pageCopy.placeholder}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, titre: event.target.value }))
                      }
                      required
                    />
                  </FormField>

                  <FormField label="Type" htmlFor="annonce-type-client">
                    <select
                      id="annonce-type-client"
                      className="input"
                      value={form.type}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          type: event.target.value,
                          prix_ht: event.target.value === "don" ? "" : current.prix_ht,
                        }))
                      }
                    >
                      {annonceTypes.map((type) => (
                        <option key={type.code} value={type.code}>
                          {type.label}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField
                    label="Prix HT"
                    htmlFor="annonce-prix-client"
                    hint={form.type === "vente" ? "Obligatoire pour une vente." : "Laisse vide pour un don."}
                  >
                    <input
                      id="annonce-prix-client"
                      className="input"
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.prix_ht}
                      disabled={form.type === "don"}
                      required={form.type === "vente"}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, prix_ht: event.target.value }))
                      }
                    />
                  </FormField>
                </div>

                <FormField label="Description" htmlFor="annonce-description-client">
                  <textarea
                    id="annonce-description-client"
                    className="input input--textarea"
                    value={form.description}
                    placeholder={pageCopy.descriptionPlaceholder}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, description: event.target.value }))
                    }
                    rows={4}
                  />
                </FormField>

                <FormField label="Images" htmlFor="annonce-images-client" hint="JPG, PNG, WebP ou GIF. Maximum 5 images.">
                  <input
                    id="annonce-images-client"
                    className="input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    multiple
                    onChange={(event) => {
                      const files = Array.from(event.target.files || []).slice(0, 5);
                      setImageFiles(files);
                    }}
                  />
                  {imageFiles.length ? (
                    <small>{imageFiles.map((file) => file.name).join(", ")}</small>
                  ) : null}
                </FormField>

                <div className="client-annonce-form__actions">
                  <button className="button button--accent" type="submit" disabled={submitting}>
                    {submitting ? "Enregistrement..." : editingId ? "Mettre a jour" : pageCopy.submit}
                  </button>
                  {editingId ? (
                    <button
                      className="button button--ghost"
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setForm(emptyForm);
                        setImageFiles([]);
                      }}
                    >
                      Annuler
                    </button>
                  ) : null}
                </div>
              </form>
            </section>
          ) : null}

          <div className="client-annonces__layout">
            <section className="client-annonces__market">
              <div className="client-annonces__section-head client-annonces__section-head--split">
                <div>
                  <p className="client-annonces__eyebrow">Marketplace</p>
                  <h2>{pageCopy.marketplace}</h2>
                </div>
                <div className="client-annonces__filters">
                  <select
                    className="input"
                    value={filters.type}
                    aria-label="Filtrer par type"
                    onChange={(event) => {
                      const nextFilters = { ...filters, type: event.target.value };
                      setFilters(nextFilters);
                      loadAnnonces(nextFilters);
                    }}
                  >
                    <option value="">Tous</option>
                    {annonceTypes.map((type) => (
                      <option key={type.code} value={type.code}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input"
                    value={filters.statut}
                    aria-label="Filtrer par statut"
                    onChange={(event) => {
                      const nextFilters = { ...filters, statut: event.target.value };
                      setFilters(nextFilters);
                      loadAnnonces(nextFilters);
                    }}
                  >
                    <option value="">Tous statuts</option>
                    {annonceStatuses
                      .filter((status) => status.code !== "cloturee")
                      .map((status) => (
                        <option key={status.code} value={status.code}>
                          {status.label}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {loading ? (
                <p className="muted">Chargement...</p>
              ) : annonces.length ? (
                <div className="client-annonce-grid">
                  {annonces.map((annonce) => {
                    const image = annonceImage(annonce);
                    const owned = isOwner(annonce);
                    return (
                      <article
                        className={
                          detailAnnonce?.id === annonce.id
                            ? "client-annonce-card client-annonce-card--active"
                            : "client-annonce-card"
                        }
                        key={annonce.id}
                      >
                        <button
                          className="client-annonce-card__preview"
                          type="button"
                          onClick={() => handleInspect(annonce.id)}
                          aria-label={`Voir ${annonce.titre}`}
                        >
                          {image ? (
                            <img src={image} alt="" />
                          ) : (
                            <span className="client-annonce-card__empty">
                              <span>{typeLabel(annonce.type)}</span>
                              <small>Image a venir</small>
                            </span>
                          )}
                        </button>
                        <div className="client-annonce-card__body">
                          <div className="client-annonce-card__meta">
                            <span>{typeLabel(annonce.type)}</span>
                            <StatusBadge value={annonce.statut} />
                          </div>
                          <h3>{annonce.titre}</h3>
                          <p>{annonce.description || "Aucune description renseignee."}</p>
                          <div className="client-annonce-card__footer">
                            <strong>{annonce.type === "don" ? "Gratuit" : formatCurrency(annonce.prix_ht)}</strong>
                            <span>{annonce.nb_vues} vues</span>
                          </div>
                          <div className="client-annonce-card__actions">
                            <button
                              className="button button--small button--ghost"
                              type="button"
                              onClick={() => handleInspect(annonce.id)}
                            >
                              Voir
                            </button>
                            {owned ? (
                              <button
                                className="button button--small button--ghost"
                                type="button"
                                onClick={() => handleEdit(annonce.id)}
                              >
                                Modifier
                              </button>
                            ) : null}
                            {owned && annonce.statut !== "cloturee" ? (
                              <button
                                className="button button--small button--danger"
                                type="button"
                                onClick={() => handleClose(annonce.id)}
                              >
                                Cloturer
                              </button>
                            ) : null}
                            {canReserve(annonce) ? (
                              <button
                                className="button button--small button--accent"
                                type="button"
                                onClick={() => handleReserve(annonce)}
                                disabled={reservingId === annonce.id}
                              >
                                {reservingId === annonce.id ? "Réservation..." : "Réserver"}
                              </button>
                            ) : null}
                            {annonce.qr_code_path ? (
                              <a
                                className="button button--small button--ghost"
                                href={buildAssetUrl(annonce.qr_code_path)}
                                target="_blank"
                                rel="noreferrer"
                              >
                                QR
                              </a>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  title="Aucune annonce"
                  description={pageCopy.empty}
                />
              )}
            </section>

            <aside className="client-annonces__detail">
              <div className="client-annonces__section-head">
                <div>
                  <p className="client-annonces__eyebrow">Detail</p>
                  <h2>Fiche annonce</h2>
                </div>
              </div>

              {detailAnnonce ? (
                <div className="client-annonce-detail">
                  {detailAnnonce.photos?.length ? (
                    <div className="client-annonce-detail__gallery">
                      {detailAnnonce.photos.map((photo) => (
                        <img key={photo.id} src={buildAssetUrl(photo.chemin)} alt="" />
                      ))}
                    </div>
                  ) : (
                    <div className="client-annonce-detail__placeholder">
                      <span>{typeLabel(detailAnnonce.type)}</span>
                      <small>Image a venir</small>
                    </div>
                  )}
                  <div className="client-annonce-detail__content">
                    <div className="client-annonce-card__meta">
                      <span>{typeLabel(detailAnnonce.type)}</span>
                      <StatusBadge value={detailAnnonce.statut} />
                    </div>
                    <h3>{detailAnnonce.titre}</h3>
                    <p>{detailAnnonce.description || "Aucune description renseignee."}</p>
                    <dl>
                      <div>
                        <dt>Prix</dt>
                        <dd>{detailAnnonce.type === "don" ? "Gratuit" : formatCurrency(detailAnnonce.prix_ht)}</dd>
                      </div>
                      <div>
                        <dt>Vues</dt>
                        <dd>{detailAnnonce.nb_vues}</dd>
                      </div>
                      <div>
                        <dt>Mise a jour</dt>
                        <dd>{formatDateTime(detailAnnonce.updated_at)}</dd>
                      </div>
                    </dl>
                    {detailAnnonce.qr_code_path ? (
                      <div className="client-annonce-detail__qr">
                        <span>QR code annonce</span>
                        <img src={buildAssetUrl(detailAnnonce.qr_code_path)} alt={`QR code ${detailAnnonce.titre}`} />
                        <a
                          className="button button--small button--ghost"
                          href={buildAssetUrl(detailAnnonce.qr_code_path)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Afficher le QR
                        </a>
                      </div>
                    ) : null}
                    {isOwner(detailAnnonce) ? (
                      <div className="client-annonce-detail__actions">
                        <button className="button button--ghost" type="button" onClick={() => handleEdit(detailAnnonce.id)}>
                          Modifier
                        </button>
                        {detailAnnonce.statut !== "cloturee" ? (
                          <button className="button button--danger" type="button" onClick={() => handleClose(detailAnnonce.id)}>
                            Cloturer
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                    {canReserve(detailAnnonce) ? (
                      <button
                        className="button button--accent"
                        type="button"
                        onClick={() => handleReserve(detailAnnonce)}
                        disabled={reservingId === detailAnnonce.id}
                      >
                        {reservingId === detailAnnonce.id ? "Réservation..." : "Réserver l'annonce"}
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : (
                <EmptyState
                  title="Aucune annonce selectionnee"
                  description="Selectionne une annonce pour afficher son detail."
                />
              )}
            </aside>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Annonces"
        description="Creation, mise a jour, validation et cloture des annonces."
        actions={
          <button className="button button--ghost" type="button" onClick={() => loadAnnonces()}>
            Recharger
          </button>
        }
      />

      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <div className="annonces-dashboard">
        {canCreateAndEdit || editingId ? (
        <section className="annonces-card annonces-card--form">
          <div className="annonces-card__header">
            <div>
                <h3>{editingId ? `Modifier l'annonce #${editingId}` : "Nouvelle annonce"}</h3>
              <p>Renseigner les informations. La publication se fait apres validation admin.</p>
            </div>
          </div>

          <form className="annonces-form" onSubmit={handleSubmit}>
            <div className="annonces-form__main">
              <FormField label="Titre" htmlFor="annonce-titre">
                <input
                  id="annonce-titre"
                  className="input"
                  value={form.titre}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, titre: event.target.value }))
                  }
                  required
                />
              </FormField>

              <FormField label="Description" htmlFor="annonce-description">
                <textarea
                  id="annonce-description"
                  className="input input--textarea"
                  value={form.description}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  rows={4}
                />
              </FormField>
            </div>

            <div className="annonces-form__controls">
              <FormField label="Type" htmlFor="annonce-type">
                <select
                  id="annonce-type"
                  className="input"
                  value={form.type}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      type: event.target.value,
                      prix_ht: event.target.value === "don" ? "" : current.prix_ht,
                    }))
                  }
                >
                  {annonceTypes.map((type) => (
                    <option key={type.code} value={type.code}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField
                label="Prix HT"
                htmlFor="annonce-prix"
                hint={form.type === "vente" ? "Obligatoire pour une vente." : "Ignore pour un don."}
              >
                <input
                  id="annonce-prix"
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.prix_ht}
                  disabled={form.type === "don"}
                  required={form.type === "vente"}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      prix_ht: event.target.value,
                    }))
                  }
                />
              </FormField>

              <FormField label="Images" htmlFor="annonce-images" hint="JPG, PNG, WebP ou GIF. Maximum 5 images.">
                <input
                  id="annonce-images"
                  className="input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  multiple
                  onChange={(event) => {
                    const files = Array.from(event.target.files || []).slice(0, 5);
                    setImageFiles(files);
                  }}
                />
                {imageFiles.length ? (
                  <small>{imageFiles.map((file) => file.name).join(", ")}</small>
                ) : null}
              </FormField>
            </div>

            <div className="annonces-actions">
              <button className="button button--accent" type="submit" disabled={submitting}>
                {submitting
                  ? "Enregistrement..."
                  : editingId
                    ? "Mettre a jour"
                    : "Creer l'annonce"}
              </button>
              {editingId ? (
                <button
                  className="button button--ghost"
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setForm(emptyForm);
                    setImageFiles([]);
                  }}
                >
                  Annuler l'edition
                </button>
              ) : null}
            </div>
          </form>
        </section>
        ) : (
          <section className="annonces-card annonces-card--form">
            <div className="annonces-card__header">
              <div>
                <h3>Moderation des annonces</h3>
                <p>Le compte administrateur valide, refuse ou cloture les annonces. La creation reste reservee aux comptes particuliers et professionnels.</p>
              </div>
            </div>
          </section>
        )}

        <div className="annonces-dashboard__grid">
          <section className="annonces-card">
            <div className="annonces-card__header annonces-card__header--split">
              <div>
                <h3>Liste des annonces</h3>
                <p>Annonces disponibles</p>
              </div>
              <div className="annonces-filters">
                <select
                  className="input"
                  value={filters.type}
                  aria-label="Filtrer par type"
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, type: event.target.value }))
                  }
                >
                  <option value="">Tous</option>
                  {annonceTypes.map((type) => (
                    <option key={type.code} value={type.code}>
                      {type.label}
                    </option>
                  ))}
                </select>
                <select
                  className="input"
                  value={filters.statut}
                  aria-label="Filtrer par statut"
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      statut: event.target.value,
                    }))
                  }
                >
                  <option value="">Tous statuts</option>
                  {annonceStatuses.map((status) => (
                    <option key={status.code} value={status.code}>
                      {status.label}
                    </option>
                  ))}
                </select>
                <button className="button button--ghost" type="button" onClick={() => loadAnnonces()}>
                  Appliquer
                </button>
              </div>
            </div>

          {loading ? (
            <p className="muted">Chargement...</p>
          ) : annonces.length ? (
            <div className="annonces-table-wrap">
              <table className="annonces-table">
                <thead>
                  <tr>
                    <th>Image</th>
                    <th>Titre</th>
                    <th>Type</th>
                    <th>Prix HT</th>
                    <th>Statut</th>
                    <th>Vues</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {annonces.map((annonce) => (
                    <tr key={annonce.id}>
                      <td data-label="Image">
                        {annonce.photos?.[0] ? (
                          <img
                            className="table-image"
                            src={buildAssetUrl(annonce.photos[0].chemin)}
                            alt=""
                          />
                        ) : (
                          <span className="muted">-</span>
                        )}
                      </td>
                      <td data-label="Titre">
                        <strong>{annonce.titre}</strong>
                      </td>
                      <td data-label="Type">{annonce.type}</td>
                      <td data-label="Prix HT">{formatCurrency(annonce.prix_ht)}</td>
                      <td data-label="Statut">
                        <StatusBadge value={annonce.statut} />
                      </td>
                      <td data-label="Vues">{annonce.nb_vues}</td>
                      <td data-label="Actions">
                        <div className="table-actions">
                          <button
                            className="button button--small button--ghost"
                            type="button"
                            onClick={() => handleInspect(annonce.id)}
                          >
                            Voir
                          </button>
                          {canCreateAndEdit && isOwner(annonce) ? (
                            <button
                              className="button button--small button--ghost"
                              type="button"
                              onClick={() => handleEdit(annonce.id)}
                            >
                              Editer
                            </button>
                          ) : null}
                          {canModerate ? (
                            annonce.statut !== "validee" && annonce.statut !== "cloturee" ? (
                              <>
                                <button
                                  className="button button--small"
                                  type="button"
                                  onClick={() => handleValidate(annonce.id)}
                                >
                                  Valider
                                </button>
                                <button
                                  className="button button--small button--danger"
                                  type="button"
                                  onClick={() => handleRefuse(annonce.id)}
                                >
                                  Refuser
                                </button>
                              </>
                            ) : null
                          ) : null}
                          {annonce.qr_code_path ? (
                            <a
                              className="button button--small button--ghost"
                              href={buildAssetUrl(annonce.qr_code_path)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              QR
                            </a>
                          ) : null}
                          {((canCreateAndEdit && isOwner(annonce)) || canModerate) && annonce.statut !== "cloturee" ? (
                            <button
                              className="button button--small button--danger"
                              type="button"
                              onClick={() => handleClose(annonce.id)}
                            >
                              Cloturer
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="Aucune annonce"
              description="Creer une premiere annonce ou ajuster les filtres."
            />
          )}
          </section>

          <section className="annonces-card">
            <div className="annonces-card__header">
              <div>
                <h3>Detail de l'annonce</h3>
                <p>Informations completes de l'annonce selectionnee</p>
              </div>
            </div>

          {selectedAnnonce ? (
            <div className="annonce-detail">
              {selectedAnnonce.photos?.length ? (
                <div>
                  <span>Images</span>
                  <div className="image-grid">
                    {selectedAnnonce.photos.map((photo) => (
                      <img
                        key={photo.id}
                        className="detail-image"
                        src={buildAssetUrl(photo.chemin)}
                        alt=""
                      />
                    ))}
                  </div>
                </div>
              ) : null}
              <div>
                <span>Titre</span>
                <strong>{selectedAnnonce.titre}</strong>
              </div>
              <div>
                <span>Description</span>
                <strong>{selectedAnnonce.description || "-"}</strong>
              </div>
              <div>
                <span>Type</span>
                <strong>{selectedAnnonce.type}</strong>
              </div>
              <div>
                <span>Prix</span>
                <strong>{formatCurrency(selectedAnnonce.prix_ht)}</strong>
              </div>
              <div>
                <span>Statut</span>
                <StatusBadge value={selectedAnnonce.statut} />
              </div>
              <div>
                <span>Derniere mise a jour</span>
                <strong>{formatDateTime(selectedAnnonce.updated_at)}</strong>
              </div>
              {selectedAnnonce.qr_code_path ? (
                <div>
                  <span>QR code annonce</span>
                  <img
                    className="detail-image"
                    src={buildAssetUrl(selectedAnnonce.qr_code_path)}
                    alt={`QR code ${selectedAnnonce.titre}`}
                  />
                  <a
                    className="button button--small button--ghost"
                    href={buildAssetUrl(selectedAnnonce.qr_code_path)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Afficher le QR
                  </a>
                </div>
              ) : null}
            </div>
          ) : (
            <EmptyState
              title="Aucun detail charge"
              description="Selectionner une annonce pour recuperer la fiche detaillee."
            />
          )}
          </section>
        </div>
      </div>
    </>
  );
}
