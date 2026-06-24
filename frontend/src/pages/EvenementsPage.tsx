import type { FormEvent } from "react";
import { useEffect, useState } from "react";

import EmptyState from "../components/EmptyState";
import FormField from "../components/FormField";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../hooks/useAuth";
import {
  formatCurrency,
  formatDateTime,
  parseOptionalFloat,
  parseOptionalInteger,
  toApiDateTime,
} from "../lib/format";
import { evenementsApi, paiementsApi, referencesApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { Evenement, InscriptionEvenement, ReferenceOption, TypeEvenement } from "../types/api";

const emptyForm = {
  type_id: "",
  site_id: "",
  salle_id: "",
  titre: "",
  description: "",
  prix_ht: "0",
  capacite_max: "",
  date_debut: "",
  date_fin: "",
  en_ligne: false,
  lien_visio: "",
};

function formatPlaces(evenement: Evenement) {
  if (evenement.capacite_max === undefined || evenement.capacite_max === null) {
    return "Places illimitees";
  }

  return `${evenement.places_restantes ?? 0} / ${evenement.capacite_max} restantes`;
}

function isEventRegistrationClosed(evenement: Evenement) {
  return new Date(evenement.date_debut).getTime() <= Date.now();
}

export default function EvenementsPage() {
  const { isAdmin, hasRole } = useAuth();
  const isProfessional = hasRole("professionnel") || hasRole("artisan");
  const isSalarie = hasRole("salarie");
  const canCreateEvents = isAdmin || isSalarie || isProfessional;
  const canSeeRegistrations = isAdmin;
  const canValidateEvents = isAdmin;
  const [evenements, setEvenements] = useState<Evenement[]>([]);
  const [selectedEvenement, setSelectedEvenement] = useState<Evenement | null>(null);
  const [inscrits, setInscrits] = useState<InscriptionEvenement[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<InscriptionEvenement[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [filters, setFilters] = useState({ type_id: "", site_id: "", statut: "" });
  const [eventTypes, setEventTypes] = useState<TypeEvenement[]>([]);
  const [eventStatuses, setEventStatuses] = useState<ReferenceOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadEvenements();
  }, []);

  async function loadEvenements(nextFilters = filters) {
    setLoading(true);
    setError(null);

    try {
      const data = isAdmin
        ? await evenementsApi.listAdmin(nextFilters)
        : await evenementsApi.list(nextFilters);
      setEvenements(data);
      const refs = await referencesApi.all().catch(() => null);
      if (refs) {
        setEventTypes(refs.types_evenements);
        setEventStatuses(refs.evenement_statuts);
        if (!form.type_id && refs.types_evenements[0]?.id) {
          setForm((current) => ({
            ...current,
            type_id: current.type_id || String(refs.types_evenements[0].id),
          }));
        }
      }

      if (isAdmin) {
        setMyRegistrations([]);
      } else {
        const registrations = await evenementsApi.listMineRegistrations().catch(() => []);
        setMyRegistrations(registrations);
      }
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!form.date_debut || !form.date_fin) {
      setError("Date de debut et date de fin sont requises.");
      return;
    }

    try {
      if (!form.type_id) {
        setError("Choisis une categorie d'evenement.");
        return;
      }

      const payload = {
        type_id: Number(form.type_id),
        site_id: parseOptionalInteger(form.site_id),
        salle_id: parseOptionalInteger(form.salle_id),
        titre: form.titre,
        description: form.description,
        prix_ht: parseOptionalFloat(form.prix_ht) || 0,
        capacite_max: parseOptionalInteger(form.capacite_max),
        date_debut: toApiDateTime(form.date_debut),
        date_fin: toApiDateTime(form.date_fin),
        en_ligne: form.en_ligne,
        lien_visio: form.lien_visio,
      };
      const response = isAdmin
        ? await evenementsApi.createAdmin(payload)
        : await evenementsApi.create(payload);

      setNotice(response.message);
      setForm(emptyForm);
      await loadEvenements();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleInspect(id: number) {
    setError(null);

    try {
      const [evenement, registrations] = await Promise.all([
        evenementsApi.getById(id),
        canSeeRegistrations
          ? evenementsApi.listRegistrations(id).catch(() => [])
          : Promise.resolve([]),
      ]);
      setSelectedEvenement(evenement);
      setInscrits(registrations);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleRegister(id: number) {
    setError(null);
    setNotice(null);

    const evenement = evenements.find((item) => item.id === id);
    if (evenement && isEventRegistrationClosed(evenement)) {
      setError("Les inscriptions sont fermees pour cet evenement passe.");
      return;
    }

    try {
      const response = await evenementsApi.register(id);
      if (response.paiement_id) {
        const checkout = await paiementsApi.startCheckout(response.paiement_id);
        if (checkout.checkout_url) {
          window.location.assign(checkout.checkout_url);
          return;
        }
      }
      setNotice(response.message);
      await loadEvenements();
      await handleInspect(id);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleCancelRegistration(id: number) {
    setError(null);
    setNotice(null);

    try {
      const response = await evenementsApi.cancelRegistration(id);
      setNotice(response.message);
      await loadEvenements();
      await handleInspect(id);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleValidate(id: number) {
    setError(null);
    setNotice(null);

    try {
      const response = await evenementsApi.validate(id);
      setNotice(response.message);
      await loadEvenements();
      await handleInspect(id);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleRefuse(id: number) {
    setError(null);
    setNotice(null);

    try {
      const response = await evenementsApi.refuse(id);
      setNotice(response.message);
      await loadEvenements();
      if (selectedEvenement?.id === id) {
        setSelectedEvenement(null);
        setInscrits([]);
      }
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleDelete(id: number) {
    setError(null);
    setNotice(null);

    try {
      const response = await evenementsApi.delete(id);
      setNotice(response.message);
      if (selectedEvenement?.id === id) {
        setSelectedEvenement(null);
        setInscrits([]);
      }
      await loadEvenements();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleEjectRegistration(registrationId: number) {
    if (!selectedEvenement) {
      return;
    }

    setError(null);
    setNotice(null);

    try {
      const response = await evenementsApi.ejectRegistration(selectedEvenement.id, registrationId);
      setNotice(response.message);
      await loadEvenements();
      await handleInspect(selectedEvenement.id);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  function getActiveRegistration(evenementId: number) {
    return myRegistrations.find(
      (registration) =>
        registration.evenement_id === evenementId &&
        (registration.statut === "inscrit" || registration.statut === "liste_attente"),
    );
  }

  return (
    <>
      <PageHeader
        title="Evenements"
        description={
          isAdmin
            ? "Creation, validation et publication des evenements."
            : isSalarie
              ? "Creation d'ateliers, formations et animations en attente de validation administrative."
              : isProfessional
                ? "Inscrivez votre equipe aux formations ou proposez un atelier professionnel a valider."
                : "Consultez les evenements publies et gerez vos inscriptions."
        }
        actions={
          <button className="button button--ghost" type="button" onClick={() => loadEvenements()}>
            Recharger
          </button>
        }
      />

      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <div className="page-grid">
        {canCreateEvents ? (
          <SectionCard
            className="event-create-card"
            title={isAdmin ? "Creer un evenement" : "Proposer un evenement"}
            subtitle={
              isAdmin
                ? "Les evenements crees ici sont publies directement."
                : isSalarie
                  ? "Votre animation sera envoyee a l'administration pour validation avant publication."
                  : "Votre proposition professionnelle sera envoyee aux administrateurs pour validation."
            }
          >
            <form className="form-grid" onSubmit={handleCreate}>
            <div className="form-grid form-grid--two">
              <FormField label="Categorie" htmlFor="event-type">
                <select
                  id="event-type"
                  className="input"
                  value={form.type_id}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, type_id: event.target.value }))
                  }
                  required
                >
                  {eventTypes.map((eventType) => (
                    <option key={eventType.id} value={eventType.id}>
                      {eventType.nom}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Prix HT" htmlFor="event-prix">
                <input
                  id="event-prix"
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.prix_ht}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, prix_ht: event.target.value }))
                  }
                />
              </FormField>
            </div>

            <FormField label="Titre" htmlFor="event-title">
              <input
                id="event-title"
                className="input"
                value={form.titre}
                onChange={(event) =>
                  setForm((current) => ({ ...current, titre: event.target.value }))
                }
                required
              />
            </FormField>

            <FormField label="Description" htmlFor="event-description">
              <textarea
                id="event-description"
                className="input input--textarea"
                rows={4}
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
            </FormField>

            <div className="form-grid">
              <FormField label="Capacite max" htmlFor="event-capacity">
                <input
                  id="event-capacity"
                  className="input"
                  type="number"
                  min="1"
                  value={form.capacite_max}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      capacite_max: event.target.value,
                    }))
                  }
                />
              </FormField>
            </div>

            <div className="form-grid form-grid--two">
              <FormField label="Date de debut" htmlFor="event-start">
                <input
                  id="event-start"
                  className="input"
                  type="datetime-local"
                  value={form.date_debut}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      date_debut: event.target.value,
                    }))
                  }
                  required
                />
              </FormField>

              <FormField label="Date de fin" htmlFor="event-end">
                <input
                  id="event-end"
                  className="input"
                  type="datetime-local"
                  value={form.date_fin}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, date_fin: event.target.value }))
                  }
                  required
                />
              </FormField>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.en_ligne}
                onChange={(event) =>
                  setForm((current) => ({ ...current, en_ligne: event.target.checked }))
                }
              />
              <span>Evenement en ligne</span>
            </label>

            <FormField label="Lien visio" htmlFor="event-visio">
              <input
                id="event-visio"
                className="input"
                value={form.lien_visio}
                onChange={(event) =>
                  setForm((current) => ({ ...current, lien_visio: event.target.value }))
                }
                placeholder="https://..."
              />
            </FormField>

              <button className="button button--accent" type="submit">
                {isAdmin ? "Creer et publier" : "Envoyer la proposition"}
              </button>
            </form>
          </SectionCard>
        ) : null}

        <SectionCard className="event-filter-card" title="Filtres" subtitle="Limiter les resultats affiches">
          <div className="form-grid">
            <div className="form-grid form-grid--two">
              <FormField label="Categorie" htmlFor="event-filter-type">
                <select
                  id="event-filter-type"
                  className="input"
                  value={filters.type_id}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      type_id: event.target.value,
                    }))
                  }
                >
                  <option value="">Toutes</option>
                  {eventTypes.map((eventType) => (
                    <option key={eventType.id} value={eventType.id}>
                      {eventType.nom}
                    </option>
                  ))}
                </select>
              </FormField>

              {isAdmin ? (
                <FormField label="Statut" htmlFor="event-filter-status">
                  <select
                    id="event-filter-status"
                    className="input"
                    value={filters.statut}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        statut: event.target.value,
                      }))
                    }
                  >
                    <option value="">Tous</option>
                    {eventStatuses.map((status) => (
                      <option key={status.code} value={status.code}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              ) : null}
            </div>

            <button
              className="button button--ghost"
              type="button"
              onClick={() => loadEvenements()}
            >
              Appliquer
            </button>
          </div>
        </SectionCard>

        <SectionCard
          className="event-list-card"
          title={canCreateEvents ? (isAdmin ? "Evenements et propositions" : "Evenements disponibles et propositions") : "Evenements disponibles"}
          subtitle={
            isAdmin
              ? "Evenements admin, propositions clients et statuts de publication"
              : canCreateEvents
                ? "Evenements valides et propositions que vous avez envoyees a l'administration"
                : "Evenements valides ouverts a l'inscription"
          }
        >
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : evenements.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Titre</th>
                    <th>Dates</th>
                    <th>Prix</th>
                    <th>Places</th>
                    <th>Statut</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {evenements.map((evenement) => {
                    const activeRegistration = getActiveRegistration(evenement.id);
                    const registrationClosed = isEventRegistrationClosed(evenement);

                    return (
                      <tr key={evenement.id}>
                        <td data-label="Titre">{evenement.titre}</td>
                        <td data-label="Dates">{formatDateTime(evenement.date_debut)}</td>
                        <td data-label="Prix">{formatCurrency(evenement.prix_ht)}</td>
                        <td data-label="Places">{formatPlaces(evenement)}</td>
                        <td data-label="Statut">
                          <StatusBadge value={evenement.statut} />
                        </td>
                        <td data-label="Actions">
                          <div className="table-actions">
                            <button
                              className="button button--small button--ghost"
                              type="button"
                              onClick={() => handleInspect(evenement.id)}
                            >
                              Voir
                            </button>
                            {!isAdmin && evenement.statut === "valide" ? (
                              activeRegistration ? (
                                <button
                                  className="button button--small button--ghost"
                                  type="button"
                                  onClick={() => handleCancelRegistration(evenement.id)}
                                >
                                  Annuler
                                </button>
                              ) : registrationClosed ? (
                                <span className="pill">Inscription fermee</span>
                              ) : (
                                <button
                                  className="button button--small"
                                  type="button"
                                  onClick={() => handleRegister(evenement.id)}
                                >
                                  Inscrire
                                </button>
                              )
                            ) : null}
                            {canValidateEvents ? (
                              evenement.statut !== "valide" && evenement.statut !== "refuse" ? (
                                <>
                                  <button
                                    className="button button--small button--success"
                                    type="button"
                                    onClick={() => handleValidate(evenement.id)}
                                  >
                                    Publier
                                  </button>
                                  <button
                                    className="button button--small button--danger"
                                    type="button"
                                    onClick={() => handleRefuse(evenement.id)}
                                  >
                                    Refuser
                                  </button>
                                </>
                              ) : null
                            ) : null}
                            {isAdmin ? (
                              <button
                                className="button button--small button--danger"
                                type="button"
                                onClick={() => handleDelete(evenement.id)}
                              >
                                Supprimer
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="Aucun evenement"
              description="Creer un evenement ou verifier les filtres de recherche."
            />
          )}
        </SectionCard>

        <SectionCard
          className="event-detail-card"
          title="Detail et inscrits"
          subtitle="Informations et inscriptions de l'evenement selectionne"
        >
          {selectedEvenement ? (
            <div className="stack">
              <div className="detail-list">
                <div>
                  <span>Titre</span>
                  <strong>{selectedEvenement.titre}</strong>
                </div>
                <div>
                  <span>Periode</span>
                  <strong>
                    {formatDateTime(selectedEvenement.date_debut)} {"->"}{" "}
                    {formatDateTime(selectedEvenement.date_fin)}
                  </strong>
                </div>
                <div>
                  <span>Mode</span>
                  <strong>{selectedEvenement.en_ligne ? "En ligne" : "Sur site"}</strong>
                </div>
                <div>
                  <span>Capacite</span>
                  <strong>{formatPlaces(selectedEvenement)}</strong>
                </div>
              </div>

              {canSeeRegistrations ? (
                <div>
                  <h4>Inscriptions chargees</h4>
                  {inscrits.length ? (
                    <ul className="list">
                      {inscrits.map((inscription) => (
                        <li className="list-item" key={inscription.id}>
                          <div className="list-item__header">
                            <strong>Participant</strong>
                            <StatusBadge value={inscription.statut} />
                          </div>
                          <p className="muted">
                            Inscription {formatDateTime(inscription.date_inscription)}
                          </p>
                          {inscription.statut !== "annule" ? (
                            <div className="button-row">
                              <button
                                className="button button--small button--danger"
                                type="button"
                                onClick={() => handleEjectRegistration(inscription.id)}
                              >
                                Ejecter
                              </button>
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState
                      title="Aucun inscrit"
                      description="Cette requete ne remonte aucune inscription."
                    />
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <EmptyState
              title="Aucun evenement selectionne"
              description="Cliquer sur Voir pour charger le detail et la liste des inscrits."
            />
          )}
        </SectionCard>
      </div>
    </>
  );
}
