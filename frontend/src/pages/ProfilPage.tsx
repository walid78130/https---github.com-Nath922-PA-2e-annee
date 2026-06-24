import type { FormEvent } from "react";
import { useEffect, useState } from "react";

import EmptyState from "../components/EmptyState";
import FormField from "../components/FormField";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatCard from "../components/StatCard";
import { useAuth } from "../hooks/useAuth";
import { getAccountLabel } from "../lib/account";
import { formatDateTime, formatNumber } from "../lib/format";
import { profileApi, scoreApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { MonScoreResponse, Utilisateur } from "../types/api";

const emptyForm = {
  nom: "",
  prenom: "",
  telephone: "",
  adresse: "",
  ville: "",
  code_postal: "",
  pays: "",
};

export default function ProfilPage() {
  const { user, isAdmin, hasRole, refreshUser } = useAuth();
  const isProfessional = hasRole("professionnel") || hasRole("artisan");
  const isParticulier = hasRole("particulier");
  const isSalarie = hasRole("salarie");
  const [profile, setProfile] = useState<Utilisateur | null>(null);
  const [score, setScore] = useState<MonScoreResponse | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    setError(null);

    try {
      const [profileResponse, scoreResponse] = await Promise.all([
        profileApi.get(),
        isParticulier ? scoreApi.getMine() : Promise.resolve(null),
      ]);

      setProfile(profileResponse);
      setScore(scoreResponse);
      setForm({
        nom: profileResponse.nom || "",
        prenom: profileResponse.prenom || "",
        telephone: profileResponse.telephone || "",
        adresse: profileResponse.adresse || "",
        ville: profileResponse.ville || "",
        code_postal: profileResponse.code_postal || "",
        pays: profileResponse.pays || "",
      });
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
      const response = await profileApi.update(form);
      setNotice(response.message);
      await Promise.all([loadData(), refreshUser()]);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleTutorialSeen() {
    setError(null);
    setNotice(null);

    try {
      const response = await profileApi.markTutorialSeen();
      setNotice(response.message);
      await Promise.all([loadData(), refreshUser()]);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  function roleNames() {
    const rawRoles = (profile as { roles?: unknown } | null)?.roles;
    if (!Array.isArray(rawRoles)) {
      return [];
    }

    return rawRoles
      .map((role) => {
        if (typeof role === "string") {
          return role;
        }
        if (role && typeof role === "object" && "nom" in role && typeof role.nom === "string") {
          return role.nom;
        }
        return null;
      })
      .filter((role): role is string => Boolean(role));
  }

  return (
    <>
      <PageHeader
        title="Profil"
        description={
          isAdmin
            ? "Informations du compte administrateur et preferences de session."
            : isProfessional
            ? "Edition du profil professionnel et informations de session."
            : isSalarie
              ? "Edition du profil salarie et informations de session."
              : "Edition du profil utilisateur, tutoriel et consultation du score."
        }
        actions={
          <div className="button-row">
            <button className="button button--ghost" type="button" onClick={loadData}>
              Recharger
            </button>
            <button className="button" type="button" onClick={handleTutorialSeen}>
              Marquer tutoriel vu
            </button>
          </div>
        }
      />

      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <div className="stat-grid">
        {isParticulier ? (
          <>
            <StatCard label="Score" value={formatNumber(score?.upcycling_score)} helper="Score cumule" />
            <StatCard label="Dechets evites" value={`${formatNumber(score?.kg_dechets_evites)} kg`} />
            <StatCard label="CO2 economise" value={`${formatNumber(score?.co2_economise_kg)} kg`} />
          </>
        ) : (
          <>
            <StatCard
              label="Type de compte"
              value={isAdmin ? "Admin" : isProfessional ? "Pro" : "Salarie"}
              helper={isAdmin ? "Console backoffice" : isProfessional ? "Espace professionnel" : "Equipe plateforme"}
            />
            <StatCard
              label="Compte"
              value={profile?.actif ? "Actif" : "Inactif"}
              helper="Etat de connexion"
            />
            <StatCard
              label="Email"
              value={profile?.email_verifie ? "Verifie" : "A verifier"}
            />
          </>
        )}
        <StatCard
          label="Tutoriel"
          value={profile?.tutoriel_vu ? "Vu" : "A voir"}
          helper="Flag utilisateur"
        />
      </div>

      <div className="page-grid">
        <SectionCard title="Informations de profil" subtitle="Coordonnees et adresse">
          <form className="form-grid" onSubmit={handleSubmit}>
            <div className="form-grid form-grid--two">
              <FormField label="Prenom" htmlFor="profile-prenom">
                <input
                  id="profile-prenom"
                  className="input"
                  value={form.prenom}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, prenom: event.target.value }))
                  }
                />
              </FormField>

              <FormField label="Nom" htmlFor="profile-nom">
                <input
                  id="profile-nom"
                  className="input"
                  value={form.nom}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, nom: event.target.value }))
                  }
                />
              </FormField>
            </div>

            <FormField label="Telephone" htmlFor="profile-phone">
              <input
                id="profile-phone"
                className="input"
                value={form.telephone}
                onChange={(event) =>
                  setForm((current) => ({ ...current, telephone: event.target.value }))
                }
              />
            </FormField>

            <FormField label="Adresse" htmlFor="profile-address">
              <input
                id="profile-address"
                className="input"
                value={form.adresse}
                onChange={(event) =>
                  setForm((current) => ({ ...current, adresse: event.target.value }))
                }
              />
            </FormField>

            <div className="form-grid form-grid--three">
              <FormField label="Ville" htmlFor="profile-city">
                <input
                  id="profile-city"
                  className="input"
                  value={form.ville}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, ville: event.target.value }))
                  }
                />
              </FormField>

              <FormField label="Code postal" htmlFor="profile-postal">
                <input
                  id="profile-postal"
                  className="input"
                  value={form.code_postal}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      code_postal: event.target.value,
                    }))
                  }
                />
              </FormField>

              <FormField label="Pays" htmlFor="profile-country">
                <input
                  id="profile-country"
                  className="input"
                  value={form.pays}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, pays: event.target.value }))
                  }
                />
              </FormField>
            </div>

            <button className="button button--accent" type="submit">
              Enregistrer le profil
            </button>
          </form>
        </SectionCard>

        <SectionCard title="Compte courant" subtitle="Informations de session">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : profile ? (
            <div className="detail-list">
              <div>
                <span>Type</span>
                <strong>{getAccountLabel(user)}</strong>
              </div>
              <div>
                <span>Email</span>
                <strong>{profile.email}</strong>
              </div>
              <div>
                <span>Actif</span>
                <strong>{profile.actif ? "Oui" : "Non"}</strong>
              </div>
              <div>
                <span>Email verifie</span>
                <strong>{profile.email_verifie ? "Oui" : "Non"}</strong>
              </div>
              <div>
                <span>Derniere connexion</span>
                <strong>{formatDateTime(profile.derniere_connexion)}</strong>
              </div>
              <div>
                <span>Date d'inscription</span>
                <strong>{formatDateTime(profile.date_inscription)}</strong>
              </div>
            </div>
          ) : (
            <EmptyState
              title="Profil indisponible"
              description="Les informations utilisateur ne sont pas disponibles."
            />
          )}
        </SectionCard>

        {isParticulier ? (
          <SectionCard title="Historique de score" subtitle="10 dernieres entrees">
            {score?.historique.length ? (
              <ul className="list">
                {score.historique.map((entry) => (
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
                title="Aucun score detaille"
                description="L'historique est vide pour le moment."
              />
            )}
          </SectionCard>
        ) : isProfessional ? (
          <SectionCard title="Informations professionnelles" subtitle="Donnees rattachees au compte pro">
            <div className="detail-list">
              <div>
                <span>Usage</span>
                <strong>Offres, scan des depots, catalogue pro et facturation</strong>
              </div>
              <div>
                <span>Role</span>
                <strong>{roleNames().join(", ") || "professionnel"}</strong>
              </div>
            </div>
          </SectionCard>
        ) : isAdmin ? (
          <SectionCard title="Acces administrateur" subtitle="Fonctions utiles au backoffice">
            <div className="detail-list">
              <div>
                <span>Console</span>
                <strong>Validations, utilisateurs, contenus et moderation</strong>
              </div>
              <div>
                <span>Role</span>
                <strong>{roleNames().join(", ") || "admin"}</strong>
              </div>
            </div>
          </SectionCard>
        ) : (
          <SectionCard title="Missions salarie" subtitle="Fonctions utiles au compte equipe">
            <div className="detail-list">
              <div>
                <span>Usage</span>
                <strong>Evenements, conseils, moderation forum et planning</strong>
              </div>
              <div>
                <span>Role</span>
                <strong>{roleNames().join(", ") || "salarie"}</strong>
              </div>
            </div>
          </SectionCard>
        )}
      </div>
    </>
  );
}
