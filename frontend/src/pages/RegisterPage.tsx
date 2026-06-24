import type { FormEvent } from "react";
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import FormField from "../components/FormField";
import LanguageSwitcher from "../components/LanguageSwitcher";
import { useAuth } from "../hooks/useAuth";
import { useI18n } from "../hooks/useI18n";
import { extractErrorMessage } from "../services/http";

const emptyForm = {
  type_utilisateur: "particulier" as "particulier" | "professionnel",
  nom: "",
  prenom: "",
  email: "",
  telephone: "",
  mot_de_passe: "",
  confirmation: "",
};

export default function RegisterPage() {
  const navigate = useNavigate();
  const { user, register } = useAuth();
  const { t } = useI18n();
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (form.mot_de_passe !== form.confirmation) {
      setError(t("auth.register.password.error", "Les mots de passe ne correspondent pas."));
      return;
    }

    setLoading(true);

    try {
      await register({
        nom: form.nom,
        prenom: form.prenom,
        email: form.email,
        telephone: form.telephone,
        mot_de_passe: form.mot_de_passe,
        type_utilisateur: form.type_utilisateur,
      });
      navigate("/", { replace: true });
    } catch (submissionError) {
      setError(extractErrorMessage(submissionError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-layout">
      <section className="auth-copy">
        <div className="auth-copy__topline">
          <p className="auth-copy__eyebrow">{t("auth.register.eyebrow", "Creation de compte")}</p>
          <LanguageSwitcher />
        </div>
        <h1 className="auth-copy__title">{t("auth.register.title", "Rejoindre UpcycleConnect")}</h1>
        <p className="auth-copy__body">
          {t(
            "auth.register.body",
            "Creez votre compte pour publier des annonces, suivre vos depots et participer aux projets de reemploi.",
          )}
        </p>

        <ul className="list">
          <li className="list-item">
            <strong>{t("auth.register.account.title", "Type de compte")}</strong>
            <p className="muted">
              {t(
                "auth.register.account.helper",
                "Particulier pour un usage personnel, professionnel pour acceder a l'espace pro.",
              )}
            </p>
          </li>
          <li className="list-item">
            <strong>{t("auth.register.name.title", "Nom / prenom / email")}</strong>
            <p className="muted">{t("auth.register.name.helper", "Informations necessaires pour identifier le compte.")}</p>
          </li>
          <li className="list-item">
            <strong>{t("auth.register.phone.title", "Telephone")}</strong>
            <p className="muted">{t("auth.register.phone.helper", "Transmis tel quel au modele utilisateur.")}</p>
          </li>
          <li className="list-item">
            <strong>{t("auth.register.password", "Mot de passe")}</strong>
            <p className="muted">
              {t("auth.register.password.helper", "Choisissez un mot de passe d'au moins 6 caracteres.")}
            </p>
          </li>
        </ul>
      </section>

      <section className="auth-card">
        <p className="page-header__eyebrow">{t("auth.register.card.eyebrow", "Inscription")}</p>
        <h2>{t("auth.register.card.title", "Creer un compte")}</h2>

        {error ? <p className="banner banner--error">{error}</p> : null}

        <form className="form-grid" onSubmit={handleSubmit}>
          <FormField label={t("auth.register.type", "Type de compte")} htmlFor="register-type-particulier">
            <div className="account-type-toggle" role="radiogroup" aria-label="Type de compte">
              <label className="account-type-option">
                <input
                  id="register-type-particulier"
                  type="radio"
                  name="type_utilisateur"
                  value="particulier"
                  checked={form.type_utilisateur === "particulier"}
                  onChange={() =>
                    setForm((current) => ({ ...current, type_utilisateur: "particulier" }))
                  }
                />
                <span>
                  <strong>{t("auth.register.private.label", "Particulier")}</strong>
                  <small>{t("auth.register.private.helper", "Annonces, depots et projets personnels.")}</small>
                </span>
              </label>

              <label className="account-type-option">
                <input
                  type="radio"
                  name="type_utilisateur"
                  value="professionnel"
                  checked={form.type_utilisateur === "professionnel"}
                  onChange={() =>
                    setForm((current) => ({ ...current, type_utilisateur: "professionnel" }))
                  }
                />
                <span>
                  <strong>{t("auth.register.pro.label", "Professionnel")}</strong>
                  <small>{t("auth.register.pro.helper", "Espace pro, services et suivi d'activite.")}</small>
                </span>
              </label>
            </div>
          </FormField>

          <div className="form-grid form-grid--two">
            <FormField label={t("auth.register.prenom", "Prenom")} htmlFor="register-prenom">
              <input
                id="register-prenom"
                className="input"
                value={form.prenom}
                onChange={(event) =>
                  setForm((current) => ({ ...current, prenom: event.target.value }))
                }
                required
              />
            </FormField>

            <FormField label={t("auth.register.nom", "Nom")} htmlFor="register-nom">
              <input
                id="register-nom"
                className="input"
                value={form.nom}
                onChange={(event) =>
                  setForm((current) => ({ ...current, nom: event.target.value }))
                }
                required
              />
            </FormField>
          </div>

          <FormField label={t("auth.register.email", "Email")} htmlFor="register-email">
            <input
              id="register-email"
              className="input"
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm((current) => ({ ...current, email: event.target.value }))
              }
              required
            />
          </FormField>

          <FormField label={t("auth.register.telephone", "Telephone")} htmlFor="register-telephone">
            <input
              id="register-telephone"
              className="input"
              value={form.telephone}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  telephone: event.target.value,
                }))
              }
            />
          </FormField>

          <div className="form-grid form-grid--two">
            <FormField label={t("auth.register.password", "Mot de passe")} htmlFor="register-password">
              <input
                id="register-password"
                className="input"
                type="password"
                value={form.mot_de_passe}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    mot_de_passe: event.target.value,
                  }))
                }
                minLength={6}
                required
              />
            </FormField>

            <FormField label={t("auth.register.confirmation", "Confirmation")} htmlFor="register-confirmation">
              <input
                id="register-confirmation"
                className="input"
                type="password"
                value={form.confirmation}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    confirmation: event.target.value,
                  }))
                }
                minLength={6}
                required
              />
            </FormField>
          </div>

          <button className="button button--accent" type="submit" disabled={loading}>
            {loading ? t("auth.register.button.loading", "Creation...") : t("auth.register.button", "Creer le compte")}
          </button>
        </form>

        <p className="auth-card__footer">
          {t("auth.register.footer.prefix", "Deja un compte ?")}{" "}
          <Link to="/login">{t("auth.register.footer.link", "Retour a la connexion")}</Link>
        </p>
      </section>
    </div>
  );
}
