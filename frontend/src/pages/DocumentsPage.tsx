import { useEffect, useState } from "react";

import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusBadge from "../components/StatusBadge";
import { documentsApi } from "../services/api";
import { buildAssetUrl, extractErrorMessage } from "../services/http";
import type { DocumentItem } from "../types/api";

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [typeFilter, setTypeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadDocuments();
  }, []);

  async function loadDocuments(nextType = typeFilter) {
    setLoading(true);
    setError(null);
    try {
      setDocuments(await documentsApi.list({ type: nextType || undefined }));
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  const documentTypes = Array.from(new Set(documents.map((document) => document.type).filter(Boolean))).sort();

  return (
    <>
      <PageHeader
        title="Documents"
        description="Documents numeriques generes automatiquement et accessibles depuis l'espace adherent."
      />
      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <SectionCard
        title="Bibliotheque"
        subtitle="PDF conserves dans l'application"
        actions={
          <select
            className="input input--compact"
            value={typeFilter}
            aria-label="Filtrer les documents par type"
            onChange={(event) => {
              setTypeFilter(event.target.value);
              loadDocuments(event.target.value);
            }}
          >
            <option value="">Tous les types</option>
            {documentTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        }
      >
        {loading ? (
          <p className="muted">Chargement...</p>
        ) : documents.length ? (
          <ul className="list">
          {documents.map((document) => (
            <li className="list-item" key={document.id}>
              <div className="list-item__header">
                <strong>{document.nom}</strong>
                <StatusBadge value={document.chemin_pdf ? "disponible" : "reference"} />
              </div>
              <div className="list-item__footer">
                <p className="muted">{document.type}</p>
                {document.chemin_pdf ? (
                  <a className="button button--small button--ghost" href={buildAssetUrl(document.chemin_pdf)} target="_blank" rel="noreferrer">
                    Ouvrir
                  </a>
                ) : (
                  <button
                    className="button button--small button--ghost"
                    type="button"
                    onClick={() => setNotice(`Document "${document.nom}" reference en base.`)}
                  >
                    Référence
                  </button>
                )}
              </div>
            </li>
          ))}
          </ul>
        ) : (
          <p className="muted">Aucun document disponible pour ce compte.</p>
        )}
      </SectionCard>
    </>
  );
}
