import type { FormEvent } from "react";
import { useEffect, useState } from "react";

import EmptyState from "../components/EmptyState";
import FormField from "../components/FormField";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../hooks/useAuth";
import { formatDateTime, parseOptionalInteger } from "../lib/format";
import { conteneursApi, referencesApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { Conteneur, DemandeDepot, ReferenceOption } from "../types/api";

const emptyRequestForm = {
  description_objet: "",
  conteneur_id: "",
};

const emptyValidationForm = {
  id: "",
  decision: "",
  motif: "",
};

const emptyScanForm = {
  id: "",
  code_barcode: "",
};

const emptyContainerForm = {
  nom: "",
  site_id: "",
  localisation_precise: "",
  capacite_max: "",
  nombre_boxes: "4",
};

const emptyBoxForm = {
  conteneur_id: "",
  code: "",
};

export default function ConteneursPage() {
  const { hasRole, isAdmin } = useAuth();
  const isProfessional = hasRole("professionnel") || hasRole("artisan");
  const canValidateRequests = isAdmin;
  const canScanRequests = isAdmin || isProfessional;
  const canListAllRequests = isAdmin || isProfessional;
  const canCreateRequest = !isAdmin && !isProfessional;
  const [conteneurs, setConteneurs] = useState<Conteneur[]>([]);
  const [myRequests, setMyRequests] = useState<DemandeDepot[]>([]);
  const [allRequests, setAllRequests] = useState<DemandeDepot[]>([]);
  const [containerFilters, setContainerFilters] = useState({ site_id: "" });
  const [requestFilters, setRequestFilters] = useState({ statut: "", site_id: "" });
  const [requestForm, setRequestForm] = useState(emptyRequestForm);
  const [validationForm, setValidationForm] = useState(emptyValidationForm);
  const [scanForm, setScanForm] = useState(emptyScanForm);
  const [containerForm, setContainerForm] = useState(emptyContainerForm);
  const [boxForm, setBoxForm] = useState(emptyBoxForm);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [depotDecisions, setDepotDecisions] = useState<ReferenceOption[]>([]);
  const [sites, setSites] = useState<ReferenceOption[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData(
    nextContainerFilters = containerFilters,
    nextRequestFilters = requestFilters,
  ) {
    setLoading(true);
    setError(null);

    try {
      const [containers, mine, all] = await Promise.all([
        conteneursApi.list(nextContainerFilters),
        canCreateRequest ? conteneursApi.listMine() : Promise.resolve([]),
        canListAllRequests
          ? conteneursApi.listAll(nextRequestFilters)
          : Promise.resolve([]),
      ]);
      setConteneurs(containers);
      setMyRequests(mine);
      setAllRequests(all);
      const refs = await referencesApi.all().catch(() => null);
      if (refs) {
        setDepotDecisions(refs.demande_depot_decisions);
        setSites(refs.sites || []);
        if (!validationForm.decision && refs.demande_depot_decisions[0]?.code) {
          setValidationForm((current) => ({
            ...current,
            decision: current.decision || refs.demande_depot_decisions[0].code,
          }));
        }
      }
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    try {
      const response = await conteneursApi.createRequest({
        description_objet: requestForm.description_objet,
        conteneur_id: parseOptionalInteger(requestForm.conteneur_id),
      });

      setNotice(response.message);
      setRequestForm(emptyRequestForm);
      await loadData();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleCreateContainer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    try {
      const response = await conteneursApi.create({
        nom: containerForm.nom.trim(),
        site_id: parseOptionalInteger(containerForm.site_id),
        localisation_precise: containerForm.localisation_precise.trim(),
        capacite_max: parseOptionalInteger(containerForm.capacite_max),
        nombre_boxes: parseOptionalInteger(containerForm.nombre_boxes) || 1,
        actif: true,
      });
      setNotice(`Conteneur ${response.nom} créé avec ses box.`);
      setContainerForm(emptyContainerForm);
      await loadData();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  function siteLabel(siteId: number) {
    return sites.find((site) => site.code === String(siteId))?.label || `Site #${siteId}`;
  }

  async function handleAddBox(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!boxForm.conteneur_id) {
      setError("Selectionner un conteneur.");
      return;
    }

    try {
      const response = await conteneursApi.addBox(Number(boxForm.conteneur_id), {
        code: boxForm.code.trim() || undefined,
        actif: true,
      });
      setNotice(response.message);
      setBoxForm(emptyBoxForm);
      await loadData();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleToggleContainer(id: number) {
    setError(null);
    setNotice(null);

    try {
      const response = await conteneursApi.toggle(id);
      setNotice(response.message);
      await loadData();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleValidateRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!validationForm.id) {
      setError("Selectionner une demande.");
      return;
    }

    try {
      const response = await conteneursApi.validateRequest(Number(validationForm.id), {
        decision: validationForm.decision,
        motif: validationForm.motif,
      });

      const generatedCodes =
        response.code_barcode && response.code_ouverture
          ? ` Barcode: ${response.code_barcode} | ouverture: ${response.code_ouverture}`
          : "";
      setNotice(`${response.message}.${generatedCodes}`);
      setValidationForm(emptyValidationForm);
      await loadData();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleScanRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!scanForm.id) {
      setError("Selectionner une demande a scanner.");
      return;
    }

    try {
      const response = await conteneursApi.scanBarcode(Number(scanForm.id), {
        code_barcode: scanForm.code_barcode,
      });
      setNotice(response.message);
      setScanForm(emptyScanForm);
      await loadData();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  return (
    <>
      <PageHeader
        title={isProfessional ? "Depots et scan" : "Conteneurs"}
        description={
          isAdmin
            ? "Pilotage des conteneurs, demandes de depot, validation et scan des retraits."
            : isProfessional
              ? "Consultez les depots valides et confirmez les recuperations avec le code barcode."
              : "Creez une demande de depot et suivez les codes transmis apres validation."
        }
        actions={
          <button className="button button--ghost" type="button" onClick={() => loadData()}>
            Recharger
          </button>
        }
      />

      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <div className="page-grid">
        {isAdmin ? (
          <SectionCard title="Créer un conteneur" subtitle="Un conteneur regroupe plusieurs box de dépôt">
            <form className="form-grid" onSubmit={handleCreateContainer}>
              <div className="form-grid form-grid--two">
                <FormField label="Nom" htmlFor="container-name">
                  <input
                    id="container-name"
                    className="input"
                    value={containerForm.nom}
                    onChange={(event) =>
                      setContainerForm((current) => ({ ...current, nom: event.target.value }))
                    }
                    required
                  />
                </FormField>

                <FormField label="Site" htmlFor="container-site">
                  <select
                    id="container-site"
                    className="input"
                    value={containerForm.site_id}
                    onChange={(event) =>
                      setContainerForm((current) => ({ ...current, site_id: event.target.value }))
                    }
                  >
                    <option value="">Site par défaut</option>
                    {sites.map((site) => (
                      <option key={site.code} value={site.code}>
                        {site.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <div className="form-grid form-grid--two">
                <FormField label="Nombre de box" htmlFor="container-boxes">
                  <input
                    id="container-boxes"
                    className="input"
                    type="number"
                    min="1"
                    value={containerForm.nombre_boxes}
                    onChange={(event) =>
                      setContainerForm((current) => ({ ...current, nombre_boxes: event.target.value }))
                    }
                  />
                </FormField>
                <FormField label="Capacité max" htmlFor="container-capacity">
                  <input
                    id="container-capacity"
                    className="input"
                    type="number"
                    min="1"
                    value={containerForm.capacite_max}
                    onChange={(event) =>
                      setContainerForm((current) => ({ ...current, capacite_max: event.target.value }))
                    }
                  />
                </FormField>

                <FormField label="Localisation" htmlFor="container-location">
                  <input
                    id="container-location"
                    className="input"
                    value={containerForm.localisation_precise}
                    onChange={(event) =>
                      setContainerForm((current) => ({ ...current, localisation_precise: event.target.value }))
                    }
                  />
                </FormField>
              </div>

              <button className="button button--accent" type="submit">
                Créer le conteneur
              </button>
            </form>
          </SectionCard>
        ) : null}

        {isAdmin ? (
          <SectionCard title="Ajouter une box" subtitle="Ajouter une box à un conteneur existant">
            <form className="form-grid" onSubmit={handleAddBox}>
              <FormField label="Conteneur" htmlFor="box-container">
                <select
                  id="box-container"
                  className="input"
                  value={boxForm.conteneur_id}
                  onChange={(event) =>
                    setBoxForm((current) => ({ ...current, conteneur_id: event.target.value }))
                  }
                  required
                >
                  <option value="">Selectionner un conteneur</option>
                  {conteneurs.map((conteneur) => (
                    <option value={conteneur.id} key={conteneur.id}>
                      {conteneur.nom}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Code optionnel" htmlFor="box-code">
                <input
                  id="box-code"
                  className="input"
                  value={boxForm.code}
                  onChange={(event) =>
                    setBoxForm((current) => ({ ...current, code: event.target.value }))
                  }
                  placeholder="Généré automatiquement si vide"
                />
              </FormField>

              <button className="button" type="submit">
                Ajouter la box
              </button>
            </form>
          </SectionCard>
        ) : null}

        {canCreateRequest ? (
          <SectionCard title="Nouvelle demande de depot" subtitle="Decrire l'objet a deposer">
            <form className="form-grid" onSubmit={handleCreateRequest}>
              <FormField label="Description de l'objet" htmlFor="request-description">
                <textarea
                  id="request-description"
                  className="input input--textarea"
                  rows={4}
                  value={requestForm.description_objet}
                  onChange={(event) =>
                    setRequestForm((current) => ({
                      ...current,
                      description_objet: event.target.value,
                    }))
                  }
                  required
                />
              </FormField>

              <FormField label="Point de depot" htmlFor="request-container">
                <select
                  id="request-container"
                  className="input"
                  value={requestForm.conteneur_id}
                  onChange={(event) =>
                    setRequestForm((current) => ({
                      ...current,
                      conteneur_id: event.target.value,
                    }))
                  }
                >
                  <option value="">Choisir automatiquement</option>
                  {conteneurs.map((conteneur) => (
                    <option value={conteneur.id} key={conteneur.id}>
                      {conteneur.nom} - {conteneur.localisation_precise || "localisation a confirmer"}
                    </option>
                  ))}
                </select>
              </FormField>

              <button className="button button--accent" type="submit">
                Creer la demande
              </button>
            </form>
          </SectionCard>
        ) : null}

        {canValidateRequests ? (
          <SectionCard title="Validation admin" subtitle="Accepter, refuser ou orienter une demande">
            <form className="form-grid" onSubmit={handleValidateRequest}>
            <div className="form-grid form-grid--two">
              <FormField label="Demande" htmlFor="validation-id">
                <select
                  id="validation-id"
                  className="input"
                  value={validationForm.id}
                  onChange={(event) =>
                    setValidationForm((current) => ({ ...current, id: event.target.value }))
                  }
                  required
                >
                  <option value="">Selectionner une demande</option>
                  {allRequests
                    .filter((request) => request.statut === "en_attente")
                    .map((request) => (
                      <option value={request.id} key={request.id}>
                        {request.description_objet}
                      </option>
                    ))}
                </select>
              </FormField>

              <FormField label="Decision" htmlFor="validation-decision">
                <select
                  id="validation-decision"
                  className="input"
                  value={validationForm.decision}
                  onChange={(event) =>
                    setValidationForm((current) => ({
                      ...current,
                      decision: event.target.value,
                    }))
                  }
                >
                  {depotDecisions.map((decision) => (
                    <option key={decision.code} value={decision.code}>
                      {decision.label}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <FormField label="Motif" htmlFor="validation-motif">
              <textarea
                id="validation-motif"
                className="input input--textarea"
                rows={3}
                value={validationForm.motif}
                onChange={(event) =>
                  setValidationForm((current) => ({
                    ...current,
                    motif: event.target.value,
                  }))
                }
              />
            </FormField>

              <button className="button" type="submit">
                Valider la demande
              </button>
            </form>
          </SectionCard>
        ) : null}

        {canScanRequests ? (
          <SectionCard title="Scan professionnel" subtitle="Confirmer la recuperation avec le code">
            <form className="form-grid" onSubmit={handleScanRequest}>
            <div className="form-grid form-grid--two">
              <FormField label="Demande" htmlFor="scan-id">
                <select
                  id="scan-id"
                  className="input"
                  value={scanForm.id}
                  onChange={(event) =>
                    setScanForm((current) => ({ ...current, id: event.target.value }))
                  }
                  required
                >
                  <option value="">Selectionner une demande</option>
                  {allRequests
                    .filter((request) => request.code_barcode)
                    .map((request) => (
                      <option value={request.id} key={`${request.id}-${request.code_barcode}`}>
                        {request.description_objet}
                      </option>
                    ))}
                </select>
              </FormField>

              <FormField label="Code barcode" htmlFor="scan-barcode">
                <input
                  id="scan-barcode"
                  className="input"
                  value={scanForm.code_barcode}
                  onChange={(event) =>
                    setScanForm((current) => ({
                      ...current,
                      code_barcode: event.target.value,
                    }))
                  }
                  required
                />
              </FormField>
            </div>

              <button className="button button--success" type="submit">
                Marquer comme recupere
              </button>
            </form>
          </SectionCard>
        ) : null}

        <SectionCard title="Conteneurs disponibles" subtitle="Points de depot accessibles">
          <div className="form-grid">
            <FormField label="Filtrer par site" htmlFor="container-site-filter">
              <select
                id="container-site-filter"
                className="input"
                value={containerFilters.site_id}
                onChange={(event) =>
                  setContainerFilters({ site_id: event.target.value })
                }
              >
                <option value="">Tous les sites</option>
                {sites.map((site) => (
                  <option key={site.code} value={site.code}>
                    {site.label}
                  </option>
                ))}
              </select>
            </FormField>

            <button
              className="button button--ghost"
              type="button"
              onClick={() => loadData()}
            >
              Appliquer
            </button>
          </div>

          {loading ? (
            <p className="muted">Chargement...</p>
          ) : conteneurs.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nom</th>
                    <th>Site</th>
                    <th>Box</th>
                    <th>Code</th>
                    <th>Localisation</th>
                    {isAdmin ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {conteneurs.map((conteneur) => (
                    <tr key={conteneur.id}>
                      <td data-label="Nom">{conteneur.nom}</td>
                      <td data-label="Site">{siteLabel(conteneur.site_id)}</td>
                      <td data-label="Box">
                        {conteneur.boxes_disponibles} disponible(s) / {conteneur.boxes?.length || 0}
                      </td>
                      <td data-label="Code">{conteneur.code_unique}</td>
                      <td data-label="Localisation">{conteneur.localisation_precise}</td>
                      {isAdmin ? (
                        <td data-label="Actions">
                          <div className="table-actions">
                            <button
                              className="button button--small button--ghost"
                              type="button"
                              onClick={() => handleToggleContainer(conteneur.id)}
                            >
                              {conteneur.actif ? "Désactiver" : "Activer"}
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="Aucun conteneur"
              description="Verifier la base ou le filtre de site."
            />
          )}
        </SectionCard>

        {isAdmin ? (
          <SectionCard title="Box par conteneur" subtitle="Etat détaillé des box">
            {conteneurs.length ? (
              <ul className="list">
                {conteneurs.map((conteneur) => (
                  <li className="list-item" key={conteneur.id}>
                    <div className="list-item__header">
                      <strong>{conteneur.nom}</strong>
                      <span className="pill">
                        {conteneur.boxes_disponibles} disponible(s)
                      </span>
                    </div>
                    {conteneur.boxes?.length ? (
                      <div className="button-row">
                        {conteneur.boxes.map((box) => (
                          <span className="pill" key={box.id}>
                            {box.code} - {box.statut}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="muted">Aucune box configurée.</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Aucun conteneur" description="Créer un conteneur pour ajouter des box." />
            )}
          </SectionCard>
        ) : null}

        {!isAdmin ? (
          <SectionCard
            title={isProfessional ? "Demandes scannables" : "Mes demandes"}
            subtitle={isProfessional ? "Depots valides en attente de recuperation" : "Suivi de vos depots"}
          >
            {loading ? (
              <p className="muted">Chargement...</p>
            ) : (isProfessional ? allRequests : myRequests).length ? (
              <ul className="list">
                {(isProfessional ? allRequests : myRequests).map((request) => (
                  <li className="list-item" key={request.id}>
                    <div className="list-item__header">
                      <strong>Demande de depot</strong>
                      <StatusBadge value={request.statut} />
                    </div>
                    <p>{request.description_objet}</p>
                    <p className="muted">
                      Barcode {request.code_barcode || "-"} | Ouverture{" "}
                      {request.code_ouverture || "-"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title={isProfessional ? "Aucun depot scannable" : "Aucune demande personnelle"}
                description={isProfessional ? "Aucun depot valide n'est pret a scanner." : "Creer une premiere demande de depot."}
              />
            )}
          </SectionCard>
        ) : null}

        {canListAllRequests && isAdmin ? (
          <SectionCard title="Toutes les demandes" subtitle="Vue admin des demandes de depot">
            <div className="form-grid">
              <FormField label="Filtre statut" htmlFor="request-status-filter">
                <input
                  id="request-status-filter"
                  className="input"
                  value={requestFilters.statut}
                  onChange={(event) =>
                    setRequestFilters((current) => ({ ...current, statut: event.target.value }))
                  }
                />
              </FormField>

              <FormField label="Filtre site" htmlFor="request-site-filter">
                <select
                  id="request-site-filter"
                  className="input"
                  value={requestFilters.site_id}
                  onChange={(event) =>
                    setRequestFilters((current) => ({ ...current, site_id: event.target.value }))
                  }
                >
                  <option value="">Tous les sites</option>
                  {sites.map((site) => (
                    <option key={site.code} value={site.code}>
                      {site.label}
                    </option>
                  ))}
                </select>
              </FormField>

              <button
                className="button button--ghost"
                type="button"
                onClick={() => loadData()}
              >
                Appliquer
              </button>
            </div>

            {loading ? (
              <p className="muted">Chargement...</p>
            ) : allRequests.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Description</th>
                      <th>Statut</th>
                      <th>Decision</th>
                      <th>Maj</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allRequests.map((request) => (
                      <tr key={request.id}>
                        <td data-label="Description">{request.description_objet}</td>
                        <td data-label="Statut">
                          <StatusBadge value={request.statut} />
                        </td>
                        <td data-label="Decision">{request.decision_check || "-"}</td>
                        <td data-label="Maj">{formatDateTime(request.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="Aucune demande admin"
                description="La liste generale est vide pour ce filtre."
              />
            )}
          </SectionCard>
        ) : null}
      </div>
    </>
  );
}
