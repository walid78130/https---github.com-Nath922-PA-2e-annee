import { Link } from "react-router-dom";
import { useEffect, useState } from "react";

import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatCard from "../components/StatCard";
import { adminApi, annoncesApi, conseilsApi, conteneursApi, evenementsApi, i18nApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { Langue } from "../types/api";

const emptyMetrics = {
  validations: 0,
  annoncesEnAttente: 0,
  evenementsEnAttente: 0,
  demandesEnAttente: 0,
  users: 0,
  particuliers: 0,
  professionnels: 0,
  contenus: 0,
  contenusPublies: 0,
  comptesActifs: 0,
};

export default function BackOfficePage() {
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState(emptyMetrics);
  const [loading, setLoading] = useState(true);
  const [languages, setLanguages] = useState<Langue[]>([]);

  useEffect(() => {
    loadMetrics();
  }, []);

  async function loadMetrics() {
    setLoading(true);
    setError(null);

    const [usersResult, annoncesResult, eventsResult, demandesResult, conseilsResult, languagesResult] =
      await Promise.allSettled([
        adminApi.listUsers(),
        annoncesApi.listAdmin(),
        evenementsApi.listAdmin(),
        conteneursApi.listAll(),
        conseilsApi.list(),
        i18nApi.listLanguages(),
      ]);

    if (
      usersResult.status === "rejected" ||
      annoncesResult.status === "rejected" ||
      eventsResult.status === "rejected" ||
      demandesResult.status === "rejected" ||
      conseilsResult.status === "rejected"
    ) {
      const firstError = [
        usersResult,
        annoncesResult,
        eventsResult,
        demandesResult,
        conseilsResult,
      ].find((result) => result.status === "rejected");
      setError(firstError?.status === "rejected" ? extractErrorMessage(firstError.reason) : "Certaines donnees n'ont pas pu etre chargees.");
    }

    const users = usersResult.status === "fulfilled" ? usersResult.value : [];
    const annonces = annoncesResult.status === "fulfilled" ? annoncesResult.value : [];
    const events = eventsResult.status === "fulfilled" ? eventsResult.value : [];
    const demandes = demandesResult.status === "fulfilled" ? demandesResult.value : [];
    const conseils = conseilsResult.status === "fulfilled" ? conseilsResult.value : [];
    const loadedLanguages = languagesResult.status === "fulfilled" ? languagesResult.value : [];
    const annoncesEnAttente = annonces.filter((annonce) => annonce.statut === "en_attente").length;
    const evenementsEnAttente = events.filter((event) => event.statut === "en_attente_validation").length;
    const demandesEnAttente = demandes.filter((demande) => demande.statut === "en_attente").length;

    setMetrics({
      validations: annoncesEnAttente + evenementsEnAttente + demandesEnAttente,
      annoncesEnAttente,
      evenementsEnAttente,
      demandesEnAttente,
      users: users.length,
      particuliers: users.filter((user) => user.roles?.some((role) => role === "particulier")).length,
      professionnels: users.filter((user) =>
        user.roles?.some((role) => role === "professionnel" || role === "artisan"),
      ).length,
      contenus: conseils.length,
      contenusPublies: conseils.filter((conseil) => conseil.statut === "publie").length,
      comptesActifs: users.filter((user) => user.actif).length,
    });
    setLanguages(loadedLanguages.filter((language) => language.actif));
    setLoading(false);
  }

  return (
    <>
      <PageHeader
        title="Backoffice global"
        description="Centralisation des validations, acteurs, plannings, catalogue, notifications et conteneurs."
        actions={
          <button className="button button--ghost" type="button" onClick={loadMetrics}>
            Recharger
          </button>
        }
      />
      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <div className="stat-grid">
        <StatCard
          label="Validations"
          value={loading ? "-" : String(metrics.validations)}
          helper={`${metrics.annoncesEnAttente} annonces, ${metrics.evenementsEnAttente} evenements, ${metrics.demandesEnAttente} depots`}
        />
        <StatCard
          label="Acteurs"
          value={loading ? "-" : String(metrics.users)}
          helper={`${metrics.particuliers} particuliers / ${metrics.professionnels} pros`}
        />
        <StatCard
          label="Contenus"
          value={loading ? "-" : String(metrics.contenus)}
          helper={`${metrics.contenusPublies} publies`}
        />
        <StatCard
          label="Comptes actifs"
          value={loading ? "-" : String(metrics.comptesActifs)}
          helper="Utilisateurs autorises a se connecter"
        />
      </div>

      <div className="page-grid">
        <SectionCard title="Validations diverses" subtitle="File de traitement administrative">
          <div className="button-row">
            <Link className="button button--ghost" to="/annonces">Annonces</Link>
            <Link className="button button--ghost" to="/evenements">Evenements</Link>
            <Link className="button button--ghost" to="/conteneurs">Demandes depot</Link>
          </div>
        </SectionCard>

        <SectionCard title="Gestion editoriale" subtitle="Reservee au backoffice">
          <div className="button-row">
            <Link className="button button--ghost" to="/conseils">Conseils</Link>
            <Link className="button button--ghost" to="/forums">Moderation forums</Link>
            <Link className="button button--ghost" to="/documents">Documents</Link>
          </div>
        </SectionCard>

        <SectionCard title="Multilingue" subtitle="Langues et traductions sans Google">
          <form className="form-grid">
            <div className="form-grid form-grid--two">
              <label className="form-field">
                <span>Langue active</span>
                <select className="input" defaultValue={languages[0]?.code || ""}>
                  {languages.map((language) => (
                    <option key={language.code} value={language.code}>
                      {language.nom}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Cle de traduction</span>
                <input className="input" placeholder="dashboard.title" />
              </label>
            </div>
            <button
              className="button button--accent"
              type="button"
              onClick={() => setNotice("Cle de traduction preparee pour l'edition multilingue.")}
            >
              Preparer la traduction
            </button>
          </form>
        </SectionCard>
      </div>
    </>
  );
}
