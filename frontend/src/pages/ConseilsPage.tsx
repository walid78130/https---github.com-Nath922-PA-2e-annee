import { useEffect, useState, type FormEvent } from "react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../hooks/useAuth";
import { formatDate } from "../lib/format";
import { conseilsApi, referencesApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { Conseil, ConseilPayload, ReferenceOption } from "../types/api";

const defaultForm: ConseilPayload = {
  titre: "",
  contenu: "",
  type: "",
  image: "",
  statut: "brouillon",
};

export default function ConseilsPage() {
  const { isAdmin, hasRole } = useAuth();
  const canManageContent = isAdmin || hasRole("salarie");
  const [conseils, setConseils] = useState<Conseil[]>([]);
  const [form, setForm] = useState<ConseilPayload>(defaultForm);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [conseilTypes, setConseilTypes] = useState<ReferenceOption[]>([]);

  useEffect(() => {
    let active = true;

    async function loadConseils() {
      setIsLoading(true);
      setError(null);
      try {
        const [data, refs] = await Promise.all([
          conseilsApi.list(),
          referencesApi.all().catch(() => null),
        ]);
        if (active) {
          setConseils(data);
          if (refs) {
            setConseilTypes(refs.conseil_types);
            if (!form.type && refs.conseil_types[0]?.code) {
              setForm((current) => ({ ...current, type: current.type || refs.conseil_types[0].code }));
            }
          }
        }
      } catch (loadError) {
        if (active) {
          setError(extractErrorMessage(loadError));
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    loadConseils();

    return () => {
      active = false;
    };
  }, []);

  async function refreshConseils() {
    const data = await conseilsApi.list();
    setConseils(data);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);

    if (!form.titre.trim() || !form.contenu.trim()) {
      setError("Titre et contenu sont obligatoires.");
      return;
    }

    setIsSaving(true);
    try {
      await conseilsApi.create({
        ...form,
        titre: form.titre.trim(),
        contenu: form.contenu.trim(),
        image: form.image?.trim(),
      });
      setForm(defaultForm);
      await refreshConseils();
      setNotice("Conseil enregistré. Publie-le pour le rendre visible côté client.");
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  }

  async function handlePublish(id: number) {
    setNotice(null);
    setError(null);
    try {
      const response = await conseilsApi.publish(id);
      await refreshConseils();
      setNotice(response.message);
    } catch (publishError) {
      setError(extractErrorMessage(publishError));
    }
  }

  async function handleArchive(id: number) {
    setNotice(null);
    setError(null);
    try {
      const response = await conseilsApi.archive(id);
      await refreshConseils();
      setNotice(response.message);
    } catch (archiveError) {
      setError(extractErrorMessage(archiveError));
    }
  }

  const visibleConseils = canManageContent ? conseils : conseils.filter((conseil) => conseil.statut === "publie");
  const publishedCount = conseils.filter((conseil) => conseil.statut === "publie").length;
  const typeLabel = (type: string) => conseilTypes.find((item) => item.code === type)?.label || type;

  return (
    <>
      <PageHeader
        title={canManageContent ? "Gestion des conseils" : "Conseils et ressources"}
        description={
          canManageContent
            ? isAdmin
              ? "Crée, publie et archive les contenus qui seront visibles côté client."
              : "Crée des brouillons de conseils et ressources, puis laisse l'administration les publier."
            : "Retrouve les conseils publiés par l'équipe pour mieux préparer tes annonces, dépôts et projets."
        }
      />
      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--danger">{error}</p> : null}

      <div className={canManageContent ? "page-grid" : "content-stack"}>
        <SectionCard
          title={canManageContent ? "Bibliothèque de contenus" : "Conseils publiés"}
          subtitle={
            canManageContent
              ? `${publishedCount} contenu(s) actuellement visibles côté client`
              : "Contenus validés par l'administration"
          }
        >
          {isLoading ? (
            <p className="muted">Chargement des conseils...</p>
          ) : visibleConseils.length ? (
            <ul className="list">
              {visibleConseils.map((conseil) => (
                <li className="list-item" key={conseil.id}>
                  <div className="list-item__header">
                    <div>
                      <strong>{conseil.titre}</strong>
                      <p className="muted">
                        {typeLabel(conseil.type)} - {formatDate(conseil.created_at)} - {conseil.nb_vues} vue(s)
                      </p>
                    </div>
                    {canManageContent ? <StatusBadge value={conseil.statut} /> : null}
                  </div>
                  {conseil.image ? (
                    <img className="media-thumb media-thumb--wide" src={conseil.image} alt="" />
                  ) : null}
                  <p>{conseil.contenu}</p>
                  {canManageContent ? (
                    <div className="list-item__footer">
                      <p className="muted">{typeLabel(conseil.type)}</p>
                      {isAdmin ? (
                        <div className="button-row">
                          {conseil.statut !== "publie" ? (
                            <button
                              className="button button--small button--accent"
                              type="button"
                              onClick={() => handlePublish(conseil.id)}
                            >
                              Publier
                            </button>
                          ) : null}
                          {conseil.statut !== "archive" ? (
                            <button
                              className="button button--small button--ghost"
                              type="button"
                              onClick={() => handleArchive(conseil.id)}
                            >
                              Archiver
                            </button>
                          ) : null}
                        </div>
                      ) : (
                        <p className="muted">Publication reservee a l'administration.</p>
                      )}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title={canManageContent ? "Aucun conseil" : "Aucun conseil publié"}
              description={
                canManageContent
                  ? "Crée un premier contenu, puis publie-le pour le rendre visible aux clients."
                  : "Les conseils apparaîtront ici dès qu'un administrateur les publie."
              }
            />
          )}
        </SectionCard>

        {canManageContent ? (
          <SectionCard title="Créer un conseil" subtitle={isAdmin ? "Brouillon admin avant publication client" : "Brouillon salarie en attente de publication"}>
            <form className="form-grid" onSubmit={handleSave}>
              <label className="form-field">
                <span>Titre</span>
                <input
                  className="input"
                  placeholder="Nouveau conseil"
                  value={form.titre}
                  onChange={(event) => setForm((current) => ({ ...current, titre: event.target.value }))}
                />
              </label>
              <label className="form-field">
                <span>Type</span>
                <input
                  className="input"
                  list="conseil-type-options"
                  placeholder="Ex: conseil"
                  value={form.type}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, type: event.target.value }))
                  }
                />
                <datalist id="conseil-type-options">
                  {conseilTypes.map((type) => (
                    <option key={type.code} value={type.code}>
                      {type.label}
                    </option>
                  ))}
                </datalist>
              </label>
              <label className="form-field">
                <span>Image (URL optionnelle)</span>
                <input
                  className="input"
                  placeholder="https://..."
                  value={form.image || ""}
                  onChange={(event) => setForm((current) => ({ ...current, image: event.target.value }))}
                />
              </label>
              <label className="form-field">
                <span>Contenu</span>
                <textarea
                  className="input input--textarea"
                  placeholder="Rediger le conseil..."
                  value={form.contenu}
                  onChange={(event) => setForm((current) => ({ ...current, contenu: event.target.value }))}
                />
              </label>
              <div className="button-row">
                <button className="button button--accent" type="submit" disabled={isSaving}>
                  {isSaving ? "Enregistrement..." : "Enregistrer"}
                </button>
              </div>
            </form>
          </SectionCard>
        ) : null}
      </div>
    </>
  );
}
