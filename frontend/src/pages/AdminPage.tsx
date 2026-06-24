import { useEffect, useState, type FormEvent } from "react";

import EmptyState from "../components/EmptyState";
import FormField from "../components/FormField";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import { formatDateTime } from "../lib/format";
import { adminApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { Utilisateur } from "../types/api";

export default function AdminPage() {
  const [users, setUsers] = useState<Utilisateur[]>([]);
  const [filterActif, setFilterActif] = useState("");
  const [filterRole, setFilterRole] = useState("");
  const [search, setSearch] = useState("");
  const [selectedMailUser, setSelectedMailUser] = useState<Utilisateur | null>(null);
  const [mailForm, setMailForm] = useState({ subject: "", body: "" });
  const [loading, setLoading] = useState(true);
  const [mailSending, setMailSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadUsers();
  }, []);

  async function loadUsers(nextActif = filterActif) {
    setLoading(true);
    setError(null);

    try {
      const data = await adminApi.listUsers({
        actif: nextActif || undefined,
        role: filterRole || undefined,
        search: search.trim() || undefined,
      });
      setUsers(data);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  function roleNames(user: Utilisateur) {
    const rawRoles = (user as { roles?: unknown }).roles;
    if (!Array.isArray(rawRoles)) {
      return ["particulier"];
    }

    const roles = rawRoles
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

    return roles.length ? roles : ["particulier"];
  }

  async function handleToggleUser(id: number) {
    setError(null);
    setNotice(null);

    try {
      const response = await adminApi.toggleUser(id);
      setNotice(response.message);
      await loadUsers();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  function openMailForm(user: Utilisateur) {
    setSelectedMailUser(user);
    setMailForm({ subject: "", body: "" });
    setNotice(null);
    setError(null);
  }

  async function handleSendMail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedMailUser) {
      return;
    }

    setMailSending(true);
    setNotice(null);
    setError(null);

    try {
      const response = await adminApi.sendMailToUser(selectedMailUser.id, mailForm);
      setNotice(response.simulated ? `${response.message} (simulation SMTP)` : response.message);
      setSelectedMailUser(null);
      setMailForm({ subject: "", body: "" });
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setMailSending(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Administration"
        description="Liste complete des utilisateurs et bascule du statut actif."
        actions={
          <button className="button button--ghost" type="button" onClick={() => loadUsers()}>
            Recharger
          </button>
        }
      />

      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      {selectedMailUser ? (
        <SectionCard
          title="Envoyer un email"
          subtitle={`${selectedMailUser.prenom} ${selectedMailUser.nom} - ${selectedMailUser.email}`}
          actions={
            <button
              className="button button--small button--ghost"
              type="button"
              onClick={() => setSelectedMailUser(null)}
            >
              Annuler
            </button>
          }
        >
          <form className="form-grid" onSubmit={handleSendMail}>
            <FormField label="Sujet" htmlFor="mail-subject">
              <input
                id="mail-subject"
                className="input"
                type="text"
                value={mailForm.subject}
                onChange={(event) =>
                  setMailForm((current) => ({ ...current, subject: event.target.value }))
                }
                required
              />
            </FormField>

            <FormField label="Message" htmlFor="mail-body">
              <textarea
                id="mail-body"
                className="input input--textarea"
                value={mailForm.body}
                onChange={(event) =>
                  setMailForm((current) => ({ ...current, body: event.target.value }))
                }
                required
              />
            </FormField>

            <button className="button" type="submit" disabled={mailSending}>
              {mailSending ? "Envoi..." : "Envoyer l'email"}
            </button>
          </form>
        </SectionCard>
      ) : null}

      <SectionCard title="Utilisateurs" subtitle="Comptes inscrits sur la plateforme">
        <div className="form-grid">
          <label className="form-field" htmlFor="admin-active-filter">
            <span>Filtre actif</span>
            <select
              id="admin-active-filter"
              className="input"
              value={filterActif}
              onChange={(event) => setFilterActif(event.target.value)}
            >
              <option value="">Tous</option>
              <option value="true">Actifs</option>
              <option value="false">Inactifs</option>
            </select>
          </label>

          <label className="form-field" htmlFor="admin-search-filter">
            <span>Recherche</span>
            <input
              id="admin-search-filter"
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nom, prenom ou email"
            />
          </label>

          <label className="form-field" htmlFor="admin-role-filter">
            <span>Rôle</span>
            <select
              id="admin-role-filter"
              className="input"
              value={filterRole}
              onChange={(event) => setFilterRole(event.target.value)}
            >
              <option value="">Tous</option>
              <option value="particulier">Particuliers</option>
              <option value="professionnel">Professionnels</option>
              <option value="artisan">Artisans</option>
              <option value="salarie">Salariés</option>
              <option value="admin">Admins</option>
            </select>
          </label>

          <button className="button button--ghost" type="button" onClick={() => loadUsers()}>
            Appliquer
          </button>
        </div>

        {loading ? (
          <p className="muted">Chargement...</p>
        ) : users.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nom complet</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Actif</th>
                  <th>Inscription</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td data-label="Nom complet">
                      {user.prenom} {user.nom}
                    </td>
                    <td data-label="Email">{user.email}</td>
                    <td data-label="Role">{roleNames(user).join(", ")}</td>
                    <td data-label="Actif">
                      <span className={user.actif ? "pill pill--success" : "pill pill--danger"}>
                        {user.actif ? "Actif" : "Inactif"}
                      </span>
                    </td>
                    <td data-label="Inscription">{formatDateTime(user.date_inscription)}</td>
                    <td data-label="Action">
                      <div className="table-actions">
                        <button
                          className="button button--small button--ghost"
                          type="button"
                          onClick={() => openMailForm(user)}
                        >
                          Email
                        </button>
                        <button
                          className="button button--small button--ghost"
                          type="button"
                          onClick={() => handleToggleUser(user.id)}
                        >
                          Basculer
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="Aucun utilisateur"
            description="La requete admin ne renvoie aucune entree pour ce filtre."
          />
        )}
      </SectionCard>
    </>
  );
}
