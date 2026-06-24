import type { FormEvent } from "react";
import { useEffect, useState } from "react";

import EmptyState from "../components/EmptyState";
import FormField from "../components/FormField";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../hooks/useAuth";
import { formatDateTime, formatNumber, parseOptionalFloat } from "../lib/format";
import { projetsApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { EtapeProjet, ProjetUpcycling } from "../types/api";

const emptyProjectForm = {
  titre: "",
  description: "",
  kg_dechets_valorises: "",
};

const emptyStepForm = {
  ordre: "",
  titre: "",
  description: "",
};

export default function ProjetsPage() {
  const { user, hasRole, isAdmin } = useAuth();
  const isProfessional = hasRole("professionnel") || hasRole("artisan");
  const [myProjects, setMyProjects] = useState<ProjetUpcycling[]>([]);
  const [adminProjects, setAdminProjects] = useState<ProjetUpcycling[]>([]);
  const [publicProjects, setPublicProjects] = useState<ProjetUpcycling[]>([]);
  const [selectedProject, setSelectedProject] = useState<ProjetUpcycling | null>(null);
  const [steps, setSteps] = useState<EtapeProjet[]>([]);
  const [form, setForm] = useState(emptyProjectForm);
  const [stepForm, setStepForm] = useState(emptyStepForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [projectStatusFilter, setProjectStatusFilter] = useState(isAdmin ? "en_attente_validation" : "");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadProjects();
  }, []);

  async function loadProjects() {
    setLoading(true);
    setError(null);

    try {
      if (isAdmin) {
        const [adminData, published] = await Promise.all([
          projetsApi.listAdmin({ statut: projectStatusFilter || undefined }),
          projetsApi.list(),
        ]);
        setAdminProjects(adminData);
        setPublicProjects(published);
      } else {
        const [mine, published] = await Promise.all([
          projetsApi.listMine(),
          projetsApi.list(),
        ]);
        setMyProjects(mine);
        setPublicProjects(published);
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

    try {
      const payload = {
        titre: form.titre,
        description: form.description,
        kg_dechets_valorises: parseOptionalFloat(form.kg_dechets_valorises) || undefined,
      };

      if (editingId) {
        await projetsApi.update(editingId, payload);
        setNotice("Projet mis a jour. L'impact CO2 est recalculé automatiquement.");
      } else {
        const response = await projetsApi.create(payload);
        setNotice(`Projet cree. Score automatique attribue: ${formatNumber(response.score)}.`);
      }

      setForm(emptyProjectForm);
      setEditingId(null);
      await loadProjects();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleInspect(id: number) {
    setError(null);

    try {
      const [project, projectSteps] = await Promise.all([
        projetsApi.getById(id),
        projetsApi.listSteps(id),
      ]);
      setSelectedProject(project);
      setSteps(projectSteps);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleEdit(id: number) {
    setError(null);

    try {
      const project = await projetsApi.getById(id);
      setEditingId(project.id);
      setSelectedProject(project);
      setForm({
        titre: project.titre,
        description: project.description,
        kg_dechets_valorises: project.kg_dechets_valorises.toString(),
      });
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handlePublish(id: number) {
    setError(null);
    setNotice(null);

    try {
      const response = await projetsApi.publish(id);
      setNotice(response.message);
      await loadProjects();
      await handleInspect(id);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleValidateProject(id: number) {
    setError(null);
    setNotice(null);

    try {
      const response = await projetsApi.validate(id);
      setNotice(response.message);
      await loadProjects();
      await handleInspect(id);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleRefuseProject(id: number) {
    const motif = window.prompt("Motif transmis au porteur du projet :");
    if (motif === null) {
      return;
    }
    setError(null);
    setNotice(null);

    try {
      const response = await projetsApi.refuse(id, motif.trim());
      setNotice(response.message);
      await loadProjects();
      await handleInspect(id);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleAddStep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!selectedProject) {
      setError("Selectionner un projet avant d'ajouter une etape.");
      return;
    }

    try {
      await projetsApi.addStep(selectedProject.id, {
        ordre: Number(stepForm.ordre),
        titre: stepForm.titre,
        description: stepForm.description,
      });
      setNotice("Etape ajoutee.");
      setStepForm(emptyStepForm);
      await handleInspect(selectedProject.id);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  const canEditSelectedProject = !isAdmin && selectedProject?.utilisateur_id === user?.id;

  return (
    <>
      <PageHeader
        title={isAdmin ? "Validation projets" : isProfessional ? "Realisations" : "Projets"}
        description={
          isAdmin
            ? "Validation des projets avant publication et contrôle des scores d'impact."
            : isProfessional
            ? "Documentez les realisations de reemploi de votre activite et leur impact."
            : "Gestion des projets upcycling, publication et suivi des etapes."
        }
        actions={
          <button className="button button--ghost" type="button" onClick={loadProjects}>
            Recharger
          </button>
        }
      />

      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <div className="page-grid">
        {!isAdmin ? (
        <SectionCard
          title={editingId ? `Modifier le projet #${editingId}` : "Nouveau projet"}
          subtitle={isProfessional ? "Documenter une realisation client ou atelier" : "Documenter l'impact et les etapes du projet"}
        >
          <form className="form-grid" onSubmit={handleSubmit}>
            <FormField label="Titre" htmlFor="project-title">
              <input
                id="project-title"
                className="input"
                value={form.titre}
                onChange={(event) =>
                  setForm((current) => ({ ...current, titre: event.target.value }))
                }
                required
              />
            </FormField>

            <FormField label="Description" htmlFor="project-description">
              <textarea
                id="project-description"
                className="input input--textarea"
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                rows={5}
              />
            </FormField>

            <div className="form-grid form-grid--two">
              <FormField
                label="Dechets valorises (kg)"
                htmlFor="project-waste"
                hint="Optionnel : si vide, l'API estime le poids depuis le titre et la description."
              >
                <input
                  id="project-waste"
                  className="input"
                  type="number"
                  min="0"
                  step="0.1"
                  value={form.kg_dechets_valorises}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      kg_dechets_valorises: event.target.value,
                    }))
                  }
                />
              </FormField>
              <div className="impact-preview">
                <span>CO2 et score</span>
                <strong>Calculés automatiquement</strong>
                <small>Facteur selon les mots-clés matière : bois, métal, textile, plastique, verre...</small>
              </div>
            </div>

            <div className="button-row">
              <button className="button button--accent" type="submit">
                {editingId ? "Mettre a jour" : "Creer le projet"}
              </button>
              {editingId ? (
                <button
                  className="button button--ghost"
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setForm(emptyProjectForm);
                  }}
                >
                  Annuler l'edition
                </button>
              ) : null}
            </div>
          </form>
        </SectionCard>
        ) : null}

        {isAdmin ? (
          <SectionCard
            title="Projets à modérer"
            subtitle="Soumissions en attente, publiées ou refusées"
            actions={
              <select
                className="input input--compact"
                value={projectStatusFilter}
                aria-label="Filtrer les projets par statut"
                onChange={(event) => {
                  setProjectStatusFilter(event.target.value);
                  projetsApi
                    .listAdmin({ statut: event.target.value || undefined })
                    .then(setAdminProjects)
                    .catch((requestError) => setError(extractErrorMessage(requestError)));
                }}
              >
                <option value="">Tous les statuts</option>
                <option value="en_attente_validation">En attente</option>
                <option value="publie">Publiés</option>
                <option value="refuse">Refusés</option>
                <option value="en_cours">Brouillons</option>
              </select>
            }
          >
            {loading ? (
              <p className="muted">Chargement...</p>
            ) : adminProjects.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Titre</th>
                      <th>Statut</th>
                      <th>CO2</th>
                      <th>Score</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {adminProjects.map((project) => (
                      <tr key={project.id}>
                        <td data-label="Titre">{project.titre}</td>
                        <td data-label="Statut">
                          <StatusBadge value={project.statut} />
                        </td>
                        <td data-label="CO2">{formatNumber(project.impact_co2_kg)} kg</td>
                        <td data-label="Score">{formatNumber(project.upcycling_score)}</td>
                        <td data-label="Actions">
                          <div className="table-actions">
                            <button
                              className="button button--small button--ghost"
                              type="button"
                              onClick={() => handleInspect(project.id)}
                            >
                              Voir
                            </button>
                            {project.statut !== "publie" ? (
                              <button
                                className="button button--small button--success"
                                type="button"
                                onClick={() => handleValidateProject(project.id)}
                              >
                                Valider
                              </button>
                            ) : null}
                            {project.statut !== "refuse" ? (
                              <button
                                className="button button--small button--danger"
                                type="button"
                                onClick={() => handleRefuseProject(project.id)}
                              >
                                Refuser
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
              <EmptyState title="Aucun projet" description="Aucun projet ne correspond au filtre." />
            )}
          </SectionCard>
        ) : (
        <SectionCard title={isProfessional ? "Mes realisations" : "Mes projets"} subtitle={isProfessional ? "Cas clients et travaux publies" : "Vos projets en cours et publies"}>
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : myProjects.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Titre</th>
                    <th>Statut</th>
                    <th>Score</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {myProjects.map((project) => (
                    <tr key={project.id}>
                      <td data-label="Titre">{project.titre}</td>
                      <td data-label="Statut">
                        <StatusBadge value={project.statut} />
                      </td>
                      <td data-label="Score">{formatNumber(project.upcycling_score)}</td>
                      <td data-label="Actions">
                        <div className="table-actions">
                          <button
                            className="button button--small button--ghost"
                            type="button"
                            onClick={() => handleInspect(project.id)}
                          >
                            Voir
                          </button>
                          <button
                            className="button button--small button--ghost"
                            type="button"
                            onClick={() => handleEdit(project.id)}
                          >
                            Editer
                          </button>
                          {project.statut !== "publie" && project.statut !== "en_attente_validation" ? (
                            <button
                              className="button button--small button--success"
                              type="button"
                              onClick={() => handlePublish(project.id)}
                            >
                              Soumettre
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
              title="Aucun projet personnel"
              description={isProfessional ? "Cree une realisation pour alimenter cette liste." : "Creer un projet pour alimenter cette liste."}
            />
          )}
        </SectionCard>
        )}

        <SectionCard title="Projets publics" subtitle="Projets visibles par la communaute">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : publicProjects.length ? (
            <ul className="list">
              {publicProjects.map((project) => (
                <li className="list-item" key={project.id}>
                  <div className="list-item__header">
                    <strong>{project.titre}</strong>
                    <StatusBadge value={project.statut} />
                  </div>
                  <p>{project.description || "Pas de description."}</p>
                  <p className="muted">
                    Score {formatNumber(project.upcycling_score)} | Cree le{" "}
                    {formatDateTime(project.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Aucun projet public"
              description="Aucun projet publie n'est encore disponible."
            />
          )}
        </SectionCard>

        <SectionCard
          title="Detail du projet"
          subtitle="Score, impact et progression"
        >
          {selectedProject ? (
            <div className="stack">
              <div className="detail-list">
                <div>
                  <span>Titre</span>
                  <strong>{selectedProject.titre}</strong>
                </div>
                <div>
                  <span>Score</span>
                  <strong>{formatNumber(selectedProject.upcycling_score)}</strong>
                </div>
                <div>
                  <span>CO2</span>
                  <strong>{formatNumber(selectedProject.impact_co2_kg)} kg</strong>
                </div>
                <div>
                  <span>Dechets</span>
                  <strong>{formatNumber(selectedProject.kg_dechets_valorises)} kg</strong>
                </div>
              </div>

              <div>
                <h4>Etapes</h4>
                {steps.length ? (
                  <ul className="list">
                    {steps.map((step) => (
                      <li className="list-item" key={step.id}>
                        <div className="list-item__header">
                          <strong>
                            {step.ordre}. {step.titre}
                          </strong>
                          <span className="pill">{formatDateTime(step.created_at)}</span>
                        </div>
                        <p>{step.description || "Sans description."}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    title="Aucune etape"
                    description="Ce projet ne contient pas encore de jalon."
                  />
                )}
              </div>

              {canEditSelectedProject ? (
                <form className="form-grid" onSubmit={handleAddStep}>
                  <div className="form-grid form-grid--two">
                    <FormField label="Ordre" htmlFor="step-order">
                      <input
                        id="step-order"
                        className="input"
                        type="number"
                        min="1"
                        value={stepForm.ordre}
                        onChange={(event) =>
                          setStepForm((current) => ({
                            ...current,
                            ordre: event.target.value,
                          }))
                        }
                        required
                      />
                    </FormField>

                    <FormField label="Titre" htmlFor="step-title">
                      <input
                        id="step-title"
                        className="input"
                        value={stepForm.titre}
                        onChange={(event) =>
                          setStepForm((current) => ({
                            ...current,
                            titre: event.target.value,
                          }))
                        }
                        required
                      />
                    </FormField>
                  </div>

                  <FormField label="Description" htmlFor="step-description">
                    <textarea
                      id="step-description"
                      className="input input--textarea"
                      value={stepForm.description}
                      onChange={(event) =>
                        setStepForm((current) => ({
                          ...current,
                          description: event.target.value,
                        }))
                      }
                      rows={3}
                    />
                  </FormField>

                  <button className="button" type="submit">
                    Ajouter l'etape
                  </button>
                </form>
              ) : null}
            </div>
          ) : (
            <EmptyState
              title="Aucun projet selectionne"
              description="Cliquer sur Voir pour charger la fiche complete."
            />
          )}
        </SectionCard>
      </div>
    </>
  );
}
