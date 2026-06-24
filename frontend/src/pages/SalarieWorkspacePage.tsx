import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatCard from "../components/StatCard";
import StatusBadge from "../components/StatusBadge";
import { formatDateTime, formatNumber } from "../lib/format";
import { conseilsApi, evenementsApi, forumsApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { Conseil, Evenement, ForumSubject } from "../types/api";

interface SalarieWorkspaceState {
  evenements: Evenement[];
  conseils: Conseil[];
  sujets: ForumSubject[];
}

const initialState: SalarieWorkspaceState = {
  evenements: [],
  conseils: [],
  sujets: [],
};

export default function SalarieWorkspacePage() {
  const [state, setState] = useState(initialState);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadWorkspace();
  }, []);

  async function loadWorkspace() {
    setLoading(true);
    setError(null);

    const results = await Promise.allSettled([
      evenementsApi.list(),
      conseilsApi.list(),
      forumsApi.subjects(),
    ]);

    setState({
      evenements: results[0].status === "fulfilled" && Array.isArray(results[0].value) ? results[0].value : [],
      conseils: results[1].status === "fulfilled" && Array.isArray(results[1].value) ? results[1].value : [],
      sujets: results[2].status === "fulfilled" && Array.isArray(results[2].value) ? results[2].value : [],
    });

    const rejected = results.find((result) => result.status === "rejected");
    setError(rejected?.status === "rejected" ? extractErrorMessage(rejected.reason) : null);
    setLoading(false);
  }

  const upcomingEvents = state.evenements
    .filter((evenement) => new Date(evenement.date_fin).getTime() >= Date.now())
    .slice(0, 5);
  const pendingEvents = state.evenements.filter((evenement) => evenement.statut === "en_attente_validation");
  const draftConseils = state.conseils.filter((conseil) => conseil.statut === "brouillon");
  const signaledSubjects = state.sujets.filter((sujet) => sujet.signales > 0);

  return (
    <>
      <PageHeader
        title="Espace salarié"
        description="Pilotage des animations, formations, conseils et actions de modération."
        actions={
          <button className="button button--ghost" type="button" onClick={loadWorkspace}>
            Actualiser
          </button>
        }
      />

      {error ? <p className="banner banner--warning">{error}</p> : null}

      <div className="stat-grid">
        <StatCard label="Événements à venir" value={formatNumber(upcomingEvents.length)} helper="Planning d'animation" />
        <StatCard label="Propositions" value={formatNumber(pendingEvents.length)} helper="En attente admin" />
        <StatCard label="Brouillons conseils" value={formatNumber(draftConseils.length)} helper="Contenus à finaliser" />
        <StatCard label="Signalements forum" value={formatNumber(signaledSubjects.length)} helper="Modération prioritaire" />
      </div>

      <div className="page-grid">
        <SectionCard title="Actions salarié" subtitle="Raccourcis vers les missions principales">
          <div className="quick-action-grid">
            <Link className="quick-action" to="/evenements">
              <strong>Créer une formation</strong>
              <span>Proposer un atelier ou une formation à valider.</span>
            </Link>
            <Link className="quick-action" to="/conseils">
              <strong>Rédiger un conseil</strong>
              <span>Préparer une ressource pédagogique ou une news.</span>
            </Link>
            <Link className="quick-action" to="/forums">
              <strong>Modérer le forum</strong>
              <span>Traiter les messages signalés et fermer les sujets.</span>
            </Link>
            <Link className="quick-action" to="/planning">
              <strong>Voir le planning</strong>
              <span>Consulter les inscriptions et interventions prévues.</span>
            </Link>
          </div>
        </SectionCard>

        <SectionCard title="Animations à suivre" subtitle="Événements publiés ou proposés par votre compte">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : upcomingEvents.length ? (
            <ul className="list">
              {upcomingEvents.map((evenement) => (
                <li className="list-item" key={evenement.id}>
                  <div className="list-item__header">
                    <strong>{evenement.titre}</strong>
                    <StatusBadge value={evenement.statut} />
                  </div>
                  <p className="muted">{formatDateTime(evenement.date_debut)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Aucune animation" description="Créez une formation ou un atelier depuis la page événements." />
          )}
        </SectionCard>

        <SectionCard title="Conseils à finaliser" subtitle="Brouillons créés par l'équipe">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : draftConseils.length ? (
            <ul className="list">
              {draftConseils.slice(0, 5).map((conseil) => (
                <li className="list-item" key={conseil.id}>
                  <div className="list-item__header">
                    <strong>{conseil.titre}</strong>
                    <StatusBadge value={conseil.statut} />
                  </div>
                  <p className="muted">{conseil.type}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Aucun brouillon" description="Les contenus à publier apparaîtront ici." />
          )}
        </SectionCard>

        <SectionCard title="Modération forum" subtitle="Sujets avec messages signalés">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : signaledSubjects.length ? (
            <ul className="list">
              {signaledSubjects.slice(0, 5).map((sujet) => (
                <li className="list-item" key={sujet.id}>
                  <div className="list-item__header">
                    <strong>{sujet.titre}</strong>
                    <span className="pill">{sujet.signales} signalement(s)</span>
                  </div>
                  <p className="muted">{sujet.categorie}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Aucun signalement" description="Le forum ne contient aucun message signalé actif." />
          )}
        </SectionCard>
      </div>
    </>
  );
}
