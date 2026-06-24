import type { FormEvent } from "react";
import { useEffect, useState } from "react";

import EmptyState from "../components/EmptyState";
import FormField from "../components/FormField";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../hooks/useAuth";
import { formatDateTime } from "../lib/format";
import { forumsApi, referencesApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { ForumCategory, ForumMessage, ForumSubject, ReferenceOption } from "../types/api";

const emptySubjectForm = {
  categorie_id: "",
  titre: "",
  contenu: "",
};

const emptyMessageForm = {
  contenu: "",
};

const emptyCategoryForm = {
  nom: "",
  description: "",
  ordre: "",
};

export default function ForumsPage() {
  const { isAdmin, hasRole } = useAuth();
  const isModerator = isAdmin || hasRole("salarie");
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [subjects, setSubjects] = useState<ForumSubject[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<ForumSubject | null>(null);
  const [messages, setMessages] = useState<ForumMessage[]>([]);
  const [subjectForm, setSubjectForm] = useState(emptySubjectForm);
  const [messageForm, setMessageForm] = useState(emptyMessageForm);
  const [categoryForm, setCategoryForm] = useState(emptyCategoryForm);
  const [filters, setFilters] = useState({ categorie_id: "", statut: "" });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [forumStatuses, setForumStatuses] = useState<ReferenceOption[]>([]);

  useEffect(() => {
    loadForum();
  }, []);

  async function loadForum(nextFilters = filters) {
    setLoading(true);
    setError(null);

    try {
      const [categoryData, subjectData] = await Promise.all([
        forumsApi.categories(),
        forumsApi.subjects(nextFilters),
      ]);
      setCategories(Array.isArray(categoryData) ? categoryData : []);
      setSubjects(Array.isArray(subjectData) ? subjectData : []);
      const refs = await referencesApi.all().catch(() => null);
      if (refs) {
        setForumStatuses(refs.forum_statuts);
      }
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function loadThread(subject: ForumSubject) {
    setError(null);

    try {
      const response = await forumsApi.thread(subject.id);
      setSelectedSubject({ ...subject, nb_vues: response.sujet.nb_vues });
      setMessages(Array.isArray(response.messages) ? response.messages : []);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleCreateSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);

    try {
      await forumsApi.createSubject({
        categorie_id: subjectForm.categorie_id ? Number(subjectForm.categorie_id) : undefined,
        titre: subjectForm.titre.trim(),
        contenu: subjectForm.contenu.trim(),
      });
      setSubjectForm(emptySubjectForm);
      setNotice("Sujet forum cree.");
      await loadForum();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleCreateCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);

    if (!isAdmin) {
      setError("Creation de categorie reservee aux administrateurs.");
      return;
    }

    try {
      await forumsApi.createCategory({
        nom: categoryForm.nom.trim(),
        description: categoryForm.description.trim(),
        ordre: categoryForm.ordre ? Number(categoryForm.ordre) : 0,
        actif: true,
      });
      setCategoryForm(emptyCategoryForm);
      setNotice("Categorie forum ajoutee.");
      await loadForum();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSubject) {
      setError("Selectionner un sujet avant de repondre.");
      return;
    }

    setNotice(null);
    setError(null);

    try {
      await forumsApi.addMessage(selectedSubject.id, {
        contenu: messageForm.contenu.trim(),
      });
      setMessageForm(emptyMessageForm);
      setNotice("Message ajoute.");
      await Promise.all([loadThread(selectedSubject), loadForum()]);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleReport(messageId: number) {
    setNotice(null);
    setError(null);

    try {
      const response = await forumsApi.reportMessage(messageId);
      setNotice(response.message);
      if (selectedSubject) {
        await loadThread(selectedSubject);
      }
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleModerate(messageId: number, action: "masquer" | "restaurer") {
    setNotice(null);
    setError(null);

    try {
      const response = await forumsApi.moderateMessage(messageId, action);
      setNotice(response.message);
      if (selectedSubject) {
        await loadThread(selectedSubject);
      }
      await loadForum();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleSubjectStatus(statut: string) {
    if (!selectedSubject) {
      return;
    }

    setNotice(null);
    setError(null);

    try {
      const response = await forumsApi.updateSubjectStatus(selectedSubject.id, statut);
      setNotice(response.message);
      await loadForum();
      setSelectedSubject({ ...selectedSubject, statut });
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  const signaledCount = subjects.reduce((total, subject) => total + (subject.signales || 0), 0);

  return (
    <>
      <PageHeader
        title={isModerator ? "Forum et moderation" : "Forum communautaire"}
        description={
          isModerator
            ? "Suivi des discussions, signalements et actions de moderation."
            : "Echangez autour des objets, materiaux, ateliers et bonnes pratiques d'upcycling."
        }
        actions={
          <button className="button button--ghost" type="button" onClick={() => loadForum()}>
            Recharger
          </button>
        }
      />
      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <div className="stat-grid">
        <div className="stat-card">
          <p className="stat-card__label">Sujets</p>
          <strong className="stat-card__value">{subjects.length}</strong>
          <p className="stat-card__helper">Discussions visibles</p>
        </div>
        <div className="stat-card">
          <p className="stat-card__label">Signalements</p>
          <strong className="stat-card__value">{signaledCount}</strong>
          <p className="stat-card__helper">Messages a verifier</p>
        </div>
        <div className="stat-card">
          <p className="stat-card__label">Categories</p>
          <strong className="stat-card__value">{categories.length}</strong>
          <p className="stat-card__helper">Espaces actifs</p>
        </div>
        <div className="stat-card">
          <p className="stat-card__label">Mode</p>
          <strong className="stat-card__value">{isModerator ? "Moderation" : "Membre"}</strong>
          <p className="stat-card__helper">{isModerator ? "Admin / salarie" : "Lecture et contribution"}</p>
        </div>
      </div>

      <div className="page-grid">
        {isAdmin ? (
          <SectionCard title="Nouvelle categorie" subtitle="Ajouter un espace de discussion">
            <form className="form-grid" onSubmit={handleCreateCategory}>
              <div className="form-grid form-grid--two">
                <FormField label="Nom" htmlFor="forum-category-name">
                  <input
                    id="forum-category-name"
                    className="input"
                    value={categoryForm.nom}
                    onChange={(event) =>
                      setCategoryForm((current) => ({ ...current, nom: event.target.value }))
                    }
                    required
                  />
                </FormField>

                <FormField label="Ordre" htmlFor="forum-category-order">
                  <input
                    id="forum-category-order"
                    className="input"
                    type="number"
                    min="0"
                    value={categoryForm.ordre}
                    onChange={(event) =>
                      setCategoryForm((current) => ({ ...current, ordre: event.target.value }))
                    }
                  />
                </FormField>
              </div>

              <FormField label="Description" htmlFor="forum-category-description">
                <textarea
                  id="forum-category-description"
                  className="input input--textarea"
                  rows={3}
                  value={categoryForm.description}
                  onChange={(event) =>
                    setCategoryForm((current) => ({ ...current, description: event.target.value }))
                  }
                />
              </FormField>

              <button className="button" type="submit">
                Ajouter la categorie
              </button>
            </form>
          </SectionCard>
        ) : null}

        <SectionCard title="Nouveau sujet" subtitle="Ouvrir une discussion communautaire">
          <form className="form-grid" onSubmit={handleCreateSubject}>
            <FormField label="Categorie" htmlFor="forum-category">
              <select
                id="forum-category"
                className="input"
                value={subjectForm.categorie_id}
                onChange={(event) =>
                  setSubjectForm((current) => ({ ...current, categorie_id: event.target.value }))
                }
              >
                <option value="">Categorie par defaut</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.nom}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Titre" htmlFor="forum-title">
              <input
                id="forum-title"
                className="input"
                value={subjectForm.titre}
                onChange={(event) =>
                  setSubjectForm((current) => ({ ...current, titre: event.target.value }))
                }
                required
              />
            </FormField>

            <FormField label="Message" htmlFor="forum-content">
              <textarea
                id="forum-content"
                className="input input--textarea"
                rows={4}
                value={subjectForm.contenu}
                onChange={(event) =>
                  setSubjectForm((current) => ({ ...current, contenu: event.target.value }))
                }
                required
              />
            </FormField>

            <button className="button button--accent" type="submit">
              Publier le sujet
            </button>
          </form>
        </SectionCard>

        <SectionCard title="Sujets" subtitle="Discussions et signalements">
          <div className="form-grid form-grid--two">
            <FormField label="Categorie" htmlFor="forum-filter-category">
              <select
                id="forum-filter-category"
                className="input"
                value={filters.categorie_id}
                onChange={(event) => {
                  const next = { ...filters, categorie_id: event.target.value };
                  setFilters(next);
                  loadForum(next);
                }}
              >
                <option value="">Toutes</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.nom}
                  </option>
                ))}
              </select>
            </FormField>

            {isModerator ? (
              <FormField label="Statut" htmlFor="forum-filter-status">
                <select
                  id="forum-filter-status"
                  className="input"
                  value={filters.statut}
                  onChange={(event) => {
                    const next = { ...filters, statut: event.target.value };
                    setFilters(next);
                    loadForum(next);
                  }}
                >
                  <option value="">Tous</option>
                  {forumStatuses.map((status) => (
                    <option key={status.code} value={status.code}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </FormField>
            ) : null}
          </div>

          {loading ? (
            <p className="muted">Chargement...</p>
          ) : subjects.length ? (
            <ul className="list">
              {subjects.map((subject) => (
                <li className="list-item" key={subject.id}>
                  <div className="list-item__header">
                    <strong>{subject.titre}</strong>
                    <StatusBadge value={subject.statut} />
                  </div>
                  <p className="muted">
                    {subject.categorie} | {subject.messages} message(s) | {subject.nb_vues} vue(s)
                    {subject.signales ? ` | ${subject.signales} signalement(s)` : ""}
                  </p>
                  <div className="button-row">
                    <button className="button button--small button--ghost" type="button" onClick={() => loadThread(subject)}>
                      Ouvrir
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Aucun sujet" description="Ouvre une premiere discussion dans le forum." />
          )}
        </SectionCard>

        <SectionCard title="Discussion" subtitle={selectedSubject ? selectedSubject.titre : "Selectionner un sujet"}>
          {selectedSubject ? (
            <div className="content-stack">
              <div className="detail-list">
                <div>
                  <span>Statut</span>
                  <strong>{selectedSubject.statut}</strong>
                </div>
                <div>
                  <span>Categorie</span>
                  <strong>{selectedSubject.categorie}</strong>
                </div>
                <div>
                  <span>Auteur</span>
                  <strong>{selectedSubject.auteur || "Utilisateur"}</strong>
                </div>
              </div>

              {isModerator ? (
                <div className="button-row">
                  {forumStatuses
                    .filter((status) => status.code !== selectedSubject.statut)
                    .map((status) => (
                      <button
                        className={status.code === "supprime" ? "button button--small button--danger" : "button button--small button--ghost"}
                        type="button"
                        key={status.code}
                        onClick={() => handleSubjectStatus(status.code)}
                      >
                        {status.label}
                      </button>
                    ))}
                </div>
              ) : null}

              {messages.length ? (
                <ul className="list">
                  {messages.map((message) => (
                    <li className="list-item" key={message.id}>
                      <div className="list-item__header">
                        <strong>{message.auteur || "Utilisateur"}</strong>
                        <div className="button-row">
                          {message.signale ? <StatusBadge value="signale" /> : null}
                          {message.supprime ? <StatusBadge value="supprime" /> : null}
                        </div>
                      </div>
                      <p>{message.supprime ? "Message masque par la moderation." : message.contenu}</p>
                      <div className="list-item__footer">
                        <p className="muted">{formatDateTime(message.created_at)}</p>
                        <div className="button-row">
                          {!message.supprime ? (
                            <button className="button button--small button--ghost" type="button" onClick={() => handleReport(message.id)}>
                              Signaler
                            </button>
                          ) : null}
                          {isModerator ? (
                            <button
                              className="button button--small button--ghost"
                              type="button"
                              onClick={() => handleModerate(message.id, message.supprime ? "restaurer" : "masquer")}
                            >
                              {message.supprime ? "Restaurer" : "Masquer"}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="Aucun message" description="Ce sujet ne contient pas encore de message visible." />
              )}

              {selectedSubject.statut === "ouvert" || selectedSubject.statut === "epingle" ? (
                <form className="form-grid" onSubmit={handleReply}>
                  <FormField label="Repondre" htmlFor="forum-reply">
                    <textarea
                      id="forum-reply"
                      className="input input--textarea"
                      rows={3}
                      value={messageForm.contenu}
                      onChange={(event) =>
                        setMessageForm((current) => ({ ...current, contenu: event.target.value }))
                      }
                      required
                    />
                  </FormField>
                  <button className="button" type="submit">
                    Ajouter la reponse
                  </button>
                </form>
              ) : null}
            </div>
          ) : (
            <EmptyState title="Aucun sujet selectionne" description="Ouvre une discussion pour lire ses messages." />
          )}
        </SectionCard>
      </div>
    </>
  );
}
