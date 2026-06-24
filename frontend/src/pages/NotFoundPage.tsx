import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <div className="screen-center">
      <div className="not-found-card">
        <p className="page-header__eyebrow">404</p>
        <h1>Page introuvable</h1>
        <p className="muted">
          La page demandee n'existe pas.
        </p>
        <div className="button-row">
          <Link className="button button--accent" to="/">
            Retour au dashboard
          </Link>
          <Link className="button button--ghost" to="/login">
            Connexion
          </Link>
        </div>
      </div>
    </div>
  );
}
