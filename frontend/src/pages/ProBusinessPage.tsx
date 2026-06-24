import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatCard from "../components/StatCard";
import StatusBadge from "../components/StatusBadge";
import { formatCurrency } from "../lib/format";
import { businessApi, paiementsApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { BusinessSummary } from "../types/api";

export default function ProBusinessPage() {
  const [searchParams] = useSearchParams();
  const [summary, setSummary] = useState<BusinessSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<number | null>(null);

  useEffect(() => {
    loadSummary();
  }, []);

  useEffect(() => {
    const stripeStatus = searchParams.get("stripe");
    if (stripeStatus === "success") {
      setNotice("Paiement Stripe confirmé. La facture sera disponible après traitement du webhook.");
    }
    if (stripeStatus === "cancel") {
      setError("Paiement Stripe annulé. Le paiement reste en attente.");
    }
  }, [searchParams]);

  async function loadSummary() {
    setLoading(true);
    setError(null);

    try {
      setSummary(await businessApi.summary());
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handlePay(paymentId: number) {
    setNotice(null);
    setError(null);

    try {
      const response = await businessApi.startCheckout(paymentId);
      if (response.checkout_url) {
        window.location.assign(response.checkout_url);
        return;
      }
      setNotice(response.message);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleCancel(paymentId: number) {
    setNotice(null);
    setError(null);
    setCancelingId(paymentId);

    try {
      const response = await paiementsApi.cancel(paymentId);
      setNotice(response.message);
      await loadSummary();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setCancelingId(null);
    }
  }

  const openPayments = summary?.paiements.filter((paiement) => paiement.statut === "en_attente") || [];
  const receivables = summary?.revenus_dus || [];
  const dueTotal = receivables.reduce((total, item) => total + item.montant_du, 0);
  const activeAds = summary?.publicites.filter((publicite) => publicite.statut === "active").length || 0;

  return (
    <>
      <PageHeader
        title="Espace professionnel"
        description="Abonnements, contrats, publicites, facturation et achats professionnels."
        actions={
          <button className="button button--ghost" type="button" onClick={loadSummary}>
            Recharger
          </button>
        }
      />
      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <div className="stat-grid">
        <StatCard label="Abonnement" value={summary?.abonnement || "Premium"} helper="Acces aux outils avances" />
        <StatCard label="Paiements ouverts" value={String(openPayments.length)} helper="Paiements a finaliser" />
        <StatCard label="Publicites actives" value={String(activeAds)} helper="Campagnes sponsorisees" />
        <StatCard label="Montant dû" value={formatCurrency(dueTotal)} helper={`Après commission ${summary?.commission || "7%"}`} />
      </div>

      <div className="page-grid">
        <SectionCard title="Paiements dus" subtitle="Services et formations vendus via le catalogue">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : receivables.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Client</th>
                    <th>Payé client</th>
                    <th>Commission</th>
                    <th>À reverser</th>
                    <th>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {receivables.map((receivable) => (
                    <tr key={receivable.paiement_id}>
                      <td data-label="Service">{receivable.service}</td>
                      <td data-label="Client">{receivable.client || "Client"}</td>
                      <td data-label="Payé client">{formatCurrency(receivable.montant_ttc)}</td>
                      <td data-label="Commission">{receivable.commission_rate}%</td>
                      <td data-label="À reverser">{formatCurrency(receivable.montant_du)}</td>
                      <td data-label="Statut"><StatusBadge value={receivable.statut} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="Aucun paiement dû"
              description="Les ventes de vos services catalogue apparaîtront ici après paiement client."
            />
          )}
        </SectionCard>

        <SectionCard title="Contrats et abonnements" subtitle="Gestion du compte professionnel">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : summary?.contrats.length ? (
            <ul className="list">
              {summary.contrats.map((contrat) => (
                <li className="list-item" key={contrat.id}>
                  <div className="list-item__header">
                    <strong>{contrat.titre}</strong>
                    <StatusBadge value={contrat.statut} />
                  </div>
                  <p className="muted">
                    {contrat.type} | {formatCurrency(contrat.montant_ht)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Aucun contrat"
              description="Les contrats et abonnements professionnels apparaitront ici."
            />
          )}
        </SectionCard>

        <SectionCard title="Facturation" subtitle="Paiements Stripe Checkout et factures">
          {loading ? (
            <p className="muted">Chargement...</p>
          ) : summary?.paiements.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Paiement</th>
                    <th>Description</th>
                    <th>Montant TTC</th>
                    <th>Statut</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.paiements.map((paiement) => (
                    <tr key={paiement.id}>
                      <td data-label="Paiement">PAY-{paiement.id}</td>
                      <td data-label="Description">{paiement.description}</td>
                      <td data-label="Montant">{formatCurrency(paiement.montant_ttc)}</td>
                      <td data-label="Statut"><StatusBadge value={paiement.statut} /></td>
                      <td data-label="Action">
                        {paiement.statut === "en_attente" ? (
                          <div className="table-actions">
                            <button
                              className="button button--small button--accent"
                              type="button"
                              onClick={() => handlePay(paiement.id)}
                            >
                              Payer
                            </button>
                            <button
                              className="button button--small button--danger"
                              type="button"
                              onClick={() => handleCancel(paiement.id)}
                              disabled={cancelingId === paiement.id}
                            >
                              {cancelingId === paiement.id ? "Annulation..." : "Annuler"}
                            </button>
                          </div>
                        ) : paiement.statut === "annule" ? (
                          <span className="pill">Paiement annule</span>
                        ) : (
                          <span className="pill">Facture generee</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="Aucun paiement"
              description="Reserve une offre du catalogue pour generer un paiement."
            />
          )}
        </SectionCard>

        <SectionCard title="Publicites et partenariats" subtitle="Mise en avant professionnelle">
          {summary?.publicites.length ? (
            <ul className="list">
              {summary.publicites.map((publicite) => (
                <li className="list-item" key={publicite.id}>
                  <div className="list-item__header">
                    <strong>{publicite.titre}</strong>
                    <StatusBadge value={publicite.statut} />
                  </div>
                  <p className="muted">
                    {publicite.type} | Budget {formatCurrency(publicite.budget_mensuel)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Aucune campagne"
              description="Les campagnes publicitaires et partenariats seront suivis ici."
            />
          )}
        </SectionCard>

        <SectionCard title="Documents recents" subtitle="Contrats, bons et factures generes">
          {summary?.documents.length ? (
            <ul className="list">
              {summary.documents.map((document) => (
                <li className="list-item" key={document.id}>
                  <div className="list-item__header">
                    <strong>{document.nom}</strong>
                    <StatusBadge value={document.type} />
                  </div>
                  <p className="muted">{document.chemin_pdf}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Aucun document"
              description="Les documents generes seront aussi disponibles dans l'espace Documents."
            />
          )}
        </SectionCard>
      </div>
    </>
  );
}
