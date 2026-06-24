import { useEffect, useState, type FormEvent } from "react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../hooks/useAuth";
import { formatCurrency } from "../lib/format";
import { businessApi, catalogueApi, referencesApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { CatalogueService, ReferenceOption } from "../types/api";

const emptyForm = {
  nom: "",
  prix: "",
  description: "",
  type: "",
};

export default function CataloguePage() {
  const { user, isAdmin, hasRole } = useAuth();
  const isProfessional = hasRole("professionnel") || hasRole("artisan");
  const canCreateOffer = isAdmin || isProfessional;
  const [offres, setOffres] = useState<CatalogueService[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [typeFilter, setTypeFilter] = useState("");
  const [catalogueTypes, setCatalogueTypes] = useState<ReferenceOption[]>([]);

  useEffect(() => {
    loadCatalogue();
  }, []);

  async function loadCatalogue(nextType = typeFilter) {
    setLoading(true);
    setError(null);
    try {
      setOffres(await catalogueApi.list({ type: nextType }));
      const types = await referencesApi.catalogueTypes().catch(() => []);
      setCatalogueTypes(types);
      if (!form.type && types[0]?.code) {
        setForm((current) => ({ ...current, type: current.type || types[0].code }));
      }
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleReserve(offre: CatalogueService) {
    setNotice(null);
    setError(null);
    if (!offre.actif) {
      setError("Cette offre du catalogue n'est plus disponible.");
      return;
    }

    try {
      const response = await catalogueApi.reserve(offre.id);
      if (response.paiement_id) {
        const checkout = await businessApi.startCheckout(response.paiement_id);
        if (checkout.checkout_url) {
          window.location.assign(checkout.checkout_url);
          return;
        }
      }
      setNotice(response.message);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleAddOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prix = Number(form.prix);
    if (!form.nom.trim() || !form.type.trim() || Number.isNaN(prix) || prix < 0) {
      setError("Renseigne un nom, un type et un prix valide pour ajouter une offre.");
      return;
    }

    setNotice(null);
    setError(null);
    try {
      await catalogueApi.create({
        nom: form.nom.trim(),
        description: form.description.trim(),
        type: form.type.trim(),
        prix_ht: prix,
        actif: true,
      });
      setForm(emptyForm);
      setNotice(isAdmin ? "Offre ajoutée au catalogue." : "Offre envoyée à l'administration pour validation.");
      await loadCatalogue();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleToggle(id: number) {
    setNotice(null);
    setError(null);
    try {
      const response = await catalogueApi.toggle(id);
      setNotice(response.message);
      await loadCatalogue();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleDelete(id: number) {
    setNotice(null);
    setError(null);
    try {
      const response = await catalogueApi.delete(id);
      setNotice(response.message);
      await loadCatalogue();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  function typeLabel(type: string) {
    return catalogueTypes.find((item) => item.code === type)?.label || type;
  }

  return (
    <>
      <PageHeader
        title="Catalogue"
        description={
          isAdmin
            ? "Gestion des offres, ateliers, formations et services visibles côté client."
            : isProfessional
              ? "Proposez vos services au catalogue et reservez les formations utiles a votre activite."
              : "Réserve les ateliers, formations et services publiés par l'administration."
        }
        actions={
          <button className="button button--ghost" type="button" onClick={() => loadCatalogue()}>
            Recharger
          </button>
        }
      />
      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <div className="content-stack">
        <SectionCard
          title={isAdmin ? "Offres du catalogue" : isProfessional ? "Catalogue et mes propositions" : "Offres disponibles"}
          subtitle={
            isAdmin
              ? "Toutes les offres, actives ou masquées"
              : isProfessional
                ? "Services publies, formations reservables et propositions en validation"
                : "Prestations ouvertes à la réservation"
          }
          actions={
            <select
              className="input input--compact"
              value={typeFilter}
              aria-label="Filtrer le catalogue"
              onChange={(event) => {
                setTypeFilter(event.target.value);
                loadCatalogue(event.target.value);
              }}
            >
              <option value="">Tous les types</option>
              {catalogueTypes.map((type) => (
                <option key={type.code} value={type.code}>
                  {type.label}
                </option>
              ))}
            </select>
          }
        >
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : offres.length ? (
            <div className="catalogue-grid">
              {offres.map((offre) => (
                <article className="catalogue-card" key={offre.id}>
                  <div className="catalogue-card__head">
                    <span className="pill">{typeLabel(offre.type)}</span>
                    {isAdmin ? <StatusBadge value={offre.actif ? "actif" : "inactif"} /> : null}
                  </div>
                  <div>
                    <h3>{offre.nom}</h3>
                    {offre.fournisseur ? (
                      <p className="muted">
                        Proposé par {offre.fournisseur.prenom} {offre.fournisseur.nom}
                      </p>
                    ) : null}
                    <p>{offre.description || "Description à compléter."}</p>
                  </div>
                  <strong className="catalogue-card__price">{formatCurrency(offre.prix_ht)}</strong>
                  <div className="button-row">
                    {!isAdmin ? (
                      <button
                        className="button button--small button--accent"
                        type="button"
                        onClick={() => handleReserve(offre)}
                        disabled={!offre.actif || offre.fournisseur_id === user?.id}
                      >
                        {!offre.actif
                          ? "En validation"
                          : offre.fournisseur_id === user?.id
                            ? "Votre offre"
                            : isProfessional && offre.type === "abonnement"
                              ? "Souscrire"
                              : "Réserver"}
                      </button>
                    ) : (
                      <>
                        <button
                          className="button button--small button--ghost"
                          type="button"
                          onClick={() => handleToggle(offre.id)}
                        >
                          {offre.actif ? "Masquer" : "Publier"}
                        </button>
                        <button
                          className="button button--small button--danger"
                          type="button"
                          onClick={() => handleDelete(offre.id)}
                        >
                          Supprimer
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Aucune offre"
              description={isAdmin ? "Ajoute une première offre au catalogue." : "Aucune offre n'est publiée pour le moment."}
            />
          )}
        </SectionCard>

        {canCreateOffer ? (
          <SectionCard
            title={isAdmin ? "Ajouter une offre" : "Proposer une offre"}
            subtitle={isAdmin ? "Visible côté client dès publication" : "Service, atelier ou formation soumis à validation admin"}
          >
            <form className="form-grid" onSubmit={handleAddOffer}>
              <div className="form-grid form-grid--two">
                <label className="form-field">
                  <span>Nom</span>
                  <input
                    className="input"
                    placeholder="Nom de l'offre"
                    value={form.nom}
                    onChange={(event) => setForm((current) => ({ ...current, nom: event.target.value }))}
                    required
                  />
                </label>
                <label className="form-field">
                  <span>Prix HT</span>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.prix}
                    onChange={(event) => setForm((current) => ({ ...current, prix: event.target.value }))}
                    required
                  />
                </label>
              </div>
              <label className="form-field">
                <span>Type</span>
                <input
                  className="input"
                  list="catalogue-type-options"
                  placeholder="Ex: formation"
                  value={form.type}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      type: event.target.value,
                    }))
                  }
                  required
                />
                <datalist id="catalogue-type-options">
                  {catalogueTypes.map((type) => (
                    <option key={type.code} value={type.code}>
                      {type.label}
                    </option>
                  ))}
                </datalist>
              </label>
              <label className="form-field">
                <span>Description</span>
                <textarea
                  className="input input--textarea"
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                />
              </label>
              <button className="button button--accent" type="submit">
                {isAdmin ? "Ajouter au catalogue" : "Envoyer pour validation"}
              </button>
            </form>
          </SectionCard>
        ) : null}
      </div>
    </>
  );
}
