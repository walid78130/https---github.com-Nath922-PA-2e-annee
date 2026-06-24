import type { FormEvent } from "react";
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import FormField from "../components/FormField";
import LanguageSwitcher from "../components/LanguageSwitcher";
import { useAuth } from "../hooks/useAuth";
import { useI18n } from "../hooks/useI18n";
import { extractErrorMessage } from "../services/http";

export default function LoginPage() {
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await login({
        email,
        mot_de_passe: password,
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
          <p className="auth-copy__eyebrow">{t("auth.login.eyebrow", "Espace connecte")}</p>
          <LanguageSwitcher />
        </div>
        <h1 className="auth-copy__title">{t("auth.login.title", "Console UpcycleConnect")}</h1>
        <p className="auth-copy__body">
          {t(
            "auth.login.body",
            "Retrouvez vos annonces, depots, evenements, projets, notifications et outils d'administration dans un seul espace.",
          )}
        </p>

        <div className="split-metrics">
          <div className="metric-chip">
            <strong>{t("auth.login.metric1.value", "8+")}</strong>
            <span>{t("auth.login.metric1.label", "espaces metier")}</span>
          </div>
          <div className="metric-chip">
            <strong>{t("auth.login.metric2.value", "Suivi")}</strong>
            <span>{t("auth.login.metric2.label", "activites et scores")}</span>
          </div>
          <div className="metric-chip">
            <strong>{t("auth.login.metric3.value", "React")}</strong>
            <span>{t("auth.login.metric3.label", "interface rapide")}</span>
          </div>
        </div>
      </section>

      <section className="auth-card">
        <p className="page-header__eyebrow">{t("auth.login.card.eyebrow", "Connexion")}</p>
        <h2>{t("auth.login.card.title", "Acceder a la plateforme")}</h2>
        <p className="muted">
          {t("auth.login.card.subtitle", "Connectez-vous pour acceder a votre espace.")}
        </p>

        {error ? <p className="banner banner--error">{error}</p> : null}

        <form className="form-grid" onSubmit={handleSubmit}>
          <FormField label={t("auth.login.email", "Email")} htmlFor="login-email">
            <input
              id="login-email"
              className="input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="contact@upcycleconnect.fr"
              required
            />
          </FormField>

          <FormField label={t("auth.login.password", "Mot de passe")} htmlFor="login-password">
            <input
              id="login-password"
              className="input"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              required
            />
          </FormField>

          <button className="button button--accent" type="submit" disabled={loading}>
            {loading ? t("auth.login.button.loading", "Connexion...") : t("auth.login.button", "Se connecter")}
          </button>
        </form>

        <p className="auth-card__footer">
          {t("auth.login.footer.prefix", "Pas encore de compte ?")}{" "}
          <Link to="/register">{t("auth.login.footer.link", "Creer un utilisateur")}</Link>
        </p>
      </section>
    </div>
  );
}
