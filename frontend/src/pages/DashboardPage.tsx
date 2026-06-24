import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatCard from "../components/StatCard";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../hooks/useAuth";
import { formatDateTime, formatNumber } from "../lib/format";
import {
  annoncesApi,
  conteneursApi,
  evenementsApi,
  notificationsApi,
  projetsApi,
  scoreApi,
} from "../services/api";
import type {
  Annonce,
  DemandeDepot,
  Evenement,
  MonScoreResponse,
  NotificationsResponse,
  ProjetUpcycling,
} from "../types/api";

interface DashboardState {
  annonces: Annonce[];
  demandes: DemandeDepot[];
  evenements: Evenement[];
  notifications: NotificationsResponse | null;
  projets: ProjetUpcycling[];
  score: MonScoreResponse | null;
}

const initialState: DashboardState = {
  annonces: [],
  demandes: [],
  evenements: [],
  notifications: null,
  projets: [],
  score: null,
};

export default function DashboardPage() {
  const { isAdmin, hasRole } = useAuth();
  const [state, setState] = useState(initialState);
  const [loading, setLoading] = useState(true);
  const [warning, setWarning] = useState<string | null>(null);
  const isProfessional = hasRole("professionnel") || hasRole("artisan");
  const isParticulier = hasRole("particulier");

  useEffect(() => {
    loadDashboard();
  }, [isAdmin, isParticulier, isProfessional]);

  async function loadDashboard() {
    setLoading(true);
    const shouldLoadScore = !isAdmin && isParticulier;

    const results = await Promise.allSettled([
      shouldLoadScore ? scoreApi.getMine() : Promise.resolve(null),
      notificationsApi.list(),
      isAdmin ? annoncesApi.listAdmin() : annoncesApi.list(),
      isAdmin ? evenementsApi.listAdmin() : evenementsApi.list(),
      projetsApi.list(),
      isAdmin || isProfessional ? conteneursApi.listAll() : conteneursApi.listMine(),
    ]);

    const [scoreResult, notificationsResult, annoncesResult, evenementsResult, projetsResult, demandesResult] =
      results;

    setState({
      score: scoreResult.status === "fulfilled" ? scoreResult.value : null,
      notifications:
        notificationsResult.status === "fulfilled"
          ? notificationsResult.value
          : null,
      annonces: annoncesResult.status === "fulfilled" ? annoncesResult.value : [],
      evenements:
        evenementsResult.status === "fulfilled" ? evenementsResult.value : [],
      projets: projetsResult.status === "fulfilled" ? projetsResult.value : [],
      demandes:
        demandesResult.status === "fulfilled" ? demandesResult.value : [],
    });

    const failedCalls = results.filter((result) => result.status === "rejected").length;
    setWarning(
      failedCalls > 0
        ? "Certaines donnees n'ont pas pu etre chargees. Vous pouvez continuer a naviguer."
        : null,
    );
    setLoading(false);
  }

  return (
    <>
      <PageHeader
        title={isAdmin ? "Dashboard admin" : "Accueil"}
        description={
          isAdmin
            ? "Vue de pilotage pour les validations, la moderation et l'activite globale."
            : isProfessional
              ? "Vue d'ensemble de votre activite professionnelle, des offres et des demandes a traiter."
              : "Vue d'ensemble de vos annonces, depots, projets et impacts personnels."
        }
        actions={
          <button className="button button--ghost" type="button" onClick={loadDashboard}>
            Actualiser
          </button>
        }
      />

      {warning ? <p className="banner banner--warning">{warning}</p> : null}

      {isAdmin ? (
        <AdminDashboardContent state={state} loading={loading} />
      ) : (
        <ClientDashboardContent state={state} loading={loading} isProfessional={isProfessional} />
      )}
    </>
  );
}

function AdminDashboardContent({
  state,
  loading,
}: {
  state: DashboardState;
  loading: boolean;
}) {
  const annoncesEnAttente = state.annonces.filter((annonce) => annonce.statut === "en_attente").length;
  const demandesEnAttente = state.demandes.filter((demande) => demande.statut === "en_attente").length;
  const evenementsEnAttente = state.evenements.filter((evenement) =>
    ["en_attente", "en_attente_validation"].includes(evenement.statut),
  ).length;

  return (
    <>
      <div className="stat-grid">
        <StatCard label="Annonces a valider" value={formatNumber(annoncesEnAttente)} helper="File de moderation" />
        <StatCard label="Demandes depot" value={formatNumber(demandesEnAttente)} helper="Checks conteneurs" />
        <StatCard label="Evenements a valider" value={formatNumber(evenementsEnAttente)} helper="Animations et formations" />
        <StatCard label="Notifications" value={formatNumber(state.notifications?.non_lues)} helper="Messages non lus" />
      </div>

      <div className="page-grid">
        <SectionCard title="Validation annonces" subtitle="Dernieres annonces soumises">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : state.annonces.length ? (
            <ul className="list">
              {state.annonces.slice(0, 5).map((annonce) => (
                <li className="list-item" key={annonce.id}>
                  <div className="list-item__header">
                    <strong>{annonce.titre}</strong>
                    <StatusBadge value={annonce.statut} />
                  </div>
                  <p className="muted">Type {annonce.type} | Vues {annonce.nb_vues}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Aucune annonce" description="Aucune annonce a traiter pour le moment." />
          )}
        </SectionCard>

        <SectionCard title="Demandes de depot" subtitle="Controle administratif des conteneurs">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : state.demandes.length ? (
            <ul className="list">
              {state.demandes.slice(0, 5).map((demande) => (
                <li className="list-item" key={demande.id}>
                  <div className="list-item__header">
                    <strong>Demande de depot</strong>
                    <StatusBadge value={demande.statut} />
                  </div>
                  <p>{demande.description_objet}</p>
                  <p className="muted">{formatDateTime(demande.created_at)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Aucune demande" description="Aucune demande de depot a controler." />
          )}
        </SectionCard>

        <SectionCard title="Evenements" subtitle="Animations, formations et ateliers">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : state.evenements.length ? (
            <ul className="list">
              {state.evenements.slice(0, 4).map((evenement) => (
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
            <EmptyState title="Aucun evenement" description="Aucun evenement remonte." />
          )}
        </SectionCard>

        <SectionCard title="Notifications" subtitle="Suivi des messages operationnels">
          {state.notifications?.notifications.length ? (
            <ul className="list">
              {state.notifications.notifications.slice(0, 4).map((notification) => (
                <li className="list-item" key={notification.id}>
                  <div className="list-item__header">
                    <strong>{notification.titre}</strong>
                    <StatusBadge value={notification.lu ? "lue" : "non_lue"} />
                  </div>
                  <p>{notification.message}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Aucune notification" description="Aucun message administratif non lu." />
          )}
        </SectionCard>
      </div>
    </>
  );
}

function ClientDashboardContent({
  state,
  loading,
  isProfessional,
}: {
  state: DashboardState;
  loading: boolean;
  isProfessional: boolean;
}) {
  return (
    <>
      <div className="stat-grid">
        <StatCard
          label={isProfessional ? "Offres actives" : "Score upcycling"}
          value={isProfessional ? formatNumber(state.annonces.length) : formatNumber(state.score?.upcycling_score)}
          helper={isProfessional ? "Annonces visibles ou en cours" : "Score cumule"}
        />
        <StatCard
          label={isProfessional ? "Demandes de depot" : "Dechets valorises"}
          value={isProfessional ? formatNumber(state.demandes.length) : `${formatNumber(state.score?.kg_dechets_evites)} kg`}
          helper={isProfessional ? "Suivi operationnel" : "Total valorise"}
        />
        <StatCard
          label={isProfessional ? "Evenements" : "CO2 economise"}
          value={isProfessional ? formatNumber(state.evenements.length) : `${formatNumber(state.score?.co2_economise_kg)} kg`}
          helper={isProfessional ? "Planning et formations" : "Impact environnemental"}
        />
        <StatCard
          label="Notifications non lues"
          value={formatNumber(state.notifications?.non_lues)}
          helper="A surveiller"
        />
      </div>

      <div className="page-grid">
        <SectionCard
          title={isProfessional ? "Actions professionnelles" : "Actions rapides"}
          subtitle={isProfessional ? "Acces direct aux workflows utiles" : "Les actions les plus frequentes de votre espace"}
        >
          <div className="quick-action-grid">
            {isProfessional ? (
              <>
                <Link className="quick-action" to="/catalogue">
                  <strong>Proposer un service</strong>
                  <span>Ajouter une formation, un atelier ou une prestation au catalogue.</span>
                </Link>
                <Link className="quick-action" to="/conteneurs">
                  <strong>Scanner un depot</strong>
                  <span>Confirmer une recuperation avec le code barcode.</span>
                </Link>
                <Link className="quick-action" to="/annonces">
                  <strong>Publier une annonce matiere</strong>
                  <span>Mettre a disposition un lot, un don ou une vente professionnelle.</span>
                </Link>
                <Link className="quick-action" to="/pro">
                  <strong>Suivre la facturation</strong>
                  <span>Voir les paiements, reversements et documents professionnels.</span>
                </Link>
              </>
            ) : (
              <>
                <Link className="quick-action" to="/annonces">
                  <strong>Deposer une annonce</strong>
                  <span>Donner ou vendre un objet apres validation admin.</span>
                </Link>
                <Link className="quick-action" to="/conteneurs">
                  <strong>Demander un depot</strong>
                  <span>Preparer un objet pour un point de depot disponible.</span>
                </Link>
                <Link className="quick-action" to="/evenements">
                  <strong>S'inscrire a un evenement</strong>
                  <span>Ateliers, formations et animations publiees.</span>
                </Link>
                <Link className="quick-action" to="/paiements">
                  <strong>Regler mes paiements</strong>
                  <span>Finaliser les reservations et retrouver les factures.</span>
                </Link>
              </>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="Dernieres notifications"
          subtitle="Messages recents de votre espace"
        >
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : state.notifications?.notifications.length ? (
            <ul className="list">
              {state.notifications.notifications.slice(0, 4).map((notification) => (
                <li className="list-item" key={notification.id}>
                  <div className="list-item__header">
                    <strong>{notification.titre}</strong>
                    <StatusBadge value={notification.lu ? "lue" : "non_lue"} />
                  </div>
                  <p>{notification.message}</p>
                  <p className="muted">{formatDateTime(notification.created_at)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Aucune notification"
              description="La boite de reception utilisateur est vide."
            />
          )}
        </SectionCard>

        <SectionCard title="Evenements a venir" subtitle="Planning proche">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : state.evenements.length ? (
            <ul className="list">
              {state.evenements.slice(0, 4).map((evenement) => (
                <li className="list-item" key={evenement.id}>
                  <div className="list-item__header">
                    <strong>{evenement.titre}</strong>
                    <StatusBadge value={evenement.statut} />
                  </div>
                  <p className="muted">
                    {formatDateTime(evenement.date_debut)} {"->"}{" "}
                    {formatDateTime(evenement.date_fin)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Aucun evenement"
              description="Aucun evenement valide n'est remonte."
            />
          )}
        </SectionCard>

        <SectionCard title="Projets publies" subtitle="Publications actives">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : state.projets.length ? (
            <ul className="list">
              {state.projets.slice(0, 3).map((projet) => (
                <li className="list-item" key={projet.id}>
                  <div className="list-item__header">
                    <strong>{projet.titre}</strong>
                    <StatusBadge value={projet.statut} />
                  </div>
                  <p>{projet.description || "Pas de description transmise."}</p>
                  <p className="muted">
                    Score {formatNumber(projet.upcycling_score)} | CO2{" "}
                    {formatNumber(projet.impact_co2_kg)} kg
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Aucun projet"
              description="La liste des projets publics est vide."
            />
          )}
        </SectionCard>

        <SectionCard
          title={isProfessional ? "Depots a traiter" : "Mes demandes de depot"}
          subtitle={isProfessional ? "Demandes validees disponibles au scan" : "Suivi de vos depots"}
        >
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : state.demandes.length ? (
            <ul className="list">
              {state.demandes.slice(0, 4).map((demande) => (
                <li className="list-item" key={demande.id}>
                  <div className="list-item__header">
                    <strong>Demande de depot</strong>
                    <StatusBadge value={demande.statut} />
                  </div>
                  <p>{demande.description_objet}</p>
                  <p className="muted">{formatDateTime(demande.created_at)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title={isProfessional ? "Aucun depot scannable" : "Aucune demande"}
              description={
                isProfessional
                  ? "Aucune demande validee n'est actuellement disponible pour recuperation."
                  : "Aucune demande de depot n'a ete creee pour cet utilisateur."
              }
            />
          )}
        </SectionCard>

        <SectionCard title="Annonces recentes" subtitle="Offres recentes">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : state.annonces.length ? (
            <ul className="list">
              {state.annonces.slice(0, 4).map((annonce) => (
                <li className="list-item" key={annonce.id}>
                  <div className="list-item__header">
                    <strong>{annonce.titre}</strong>
                    <StatusBadge value={annonce.statut} />
                  </div>
                  <p className="muted">
                    Type {annonce.type} | Vues {annonce.nb_vues}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Aucune annonce"
              description="Les annonces validees ne remontent pas encore de donnees."
            />
          )}
        </SectionCard>

        {!isProfessional ? (
          <SectionCard
            title="Historique de score"
            subtitle="Dernieres actions comptabilisees"
          >
            {state.score?.historique.length ? (
              <ul className="list">
                {state.score.historique.slice(0, 5).map((entry) => (
                  <li className="list-item" key={entry.id}>
                    <div className="list-item__header">
                      <strong>{entry.type_action}</strong>
                      <span className="pill">{formatNumber(entry.points)} pts</span>
                    </div>
                    <p className="muted">{formatDateTime(entry.created_at)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="Aucun historique"
                description="Le score ne contient pas encore de lignes d'activite."
              />
            )}
          </SectionCard>
        ) : null}
      </div>
    </>
  );
}
