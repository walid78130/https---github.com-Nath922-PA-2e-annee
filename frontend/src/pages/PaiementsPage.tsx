import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatCard from "../components/StatCard";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../hooks/useAuth";
import { formatCurrency, formatDateTime } from "../lib/format";
import { paiementsApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { PaiementSummary } from "../types/api";

export default function PaiementsPage() {
  const { isAdmin } = useAuth();
  const [searchParams] = useSearchParams();
  const [payments, setPayments] = useState<PaiementSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [redirectingId, setRedirectingId] = useState<number | null>(null);
  const [cancelingId, setCancelingId] = useState<number | null>(null);
  const [selectedPaymentIds, setSelectedPaymentIds] = useState<number[]>([]);
  const [groupRedirecting, setGroupRedirecting] = useState(false);

  useEffect(() => {
    loadPayments();
  }, []);

  useEffect(() => {
    const stripeStatus = searchParams.get("stripe");
    const paymentId = searchParams.get("paiement_id");
    const isGroup = searchParams.get("group") === "1";
    const sessionId = searchParams.get("session_id");

    if (stripeStatus === "success") {
      if (sessionId) {
        paiementsApi
          .syncStripeSession(sessionId)
          .then((response) => {
            setNotice(response.message || "Paiement confirmé.");
            loadPayments();
          })
          .catch((syncError) => {
            setError(extractErrorMessage(syncError));
          });
      }
      setNotice(
        isGroup
          ? "Paiement groupé bien reçu. Les réservations liées sont confirmées après traitement Stripe et les paiements réglés disparaissent de cette page."
          : paymentId
          ? `Paiement #${paymentId} bien reçu. Si cela concerne un événement, votre inscription est confirmée après traitement Stripe.`
          : "Paiement bien reçu. Si cela concerne un événement, votre inscription est confirmée après traitement Stripe.",
      );
      loadPayments();
    }

    if (stripeStatus === "cancel") {
      setError(
        isGroup
          ? "Paiement groupé annulé. Les paiements restent en attente."
          : paymentId
          ? `Paiement #${paymentId} annule. Il reste en attente.`
          : "Paiement annule. Il reste en attente.",
      );
    }
  }, [searchParams]);

  async function loadPayments() {
    setLoading(true);
    setError(null);

    try {
      const data = await paiementsApi.list();
      setPayments(data);
      setSelectedPaymentIds((current) =>
        current.filter((id) =>
          data.some((payment) => payment.id === id && isPaymentGroupable(payment)),
        ),
      );
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handlePay(paymentId: number) {
    setNotice(null);
    setError(null);
    setRedirectingId(paymentId);

    try {
      const response = await paiementsApi.startCheckout(paymentId);
      if (response.checkout_url) {
        window.location.assign(response.checkout_url);
        return;
      }
      setNotice(response.message);
      await loadPayments();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setRedirectingId(null);
    }
  }

  async function handleGroupPay() {
    setNotice(null);
    setError(null);
    setGroupRedirecting(true);

    try {
      const response = await paiementsApi.startGroupCheckout(selectedPaymentIds);
      if (response.checkout_url) {
        window.location.assign(response.checkout_url);
        return;
      }
      setNotice(response.message);
      await loadPayments();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setGroupRedirecting(false);
    }
  }

  async function handleCancel(paymentId: number) {
    setNotice(null);
    setError(null);
    setCancelingId(paymentId);

    try {
      const response = await paiementsApi.cancel(paymentId);
      setNotice(response.message);
      await loadPayments();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setCancelingId(null);
    }
  }

  const pendingPayments = payments.filter((payment) => payment.statut === "en_attente");
  const paidPayments = payments.filter((payment) => payment.statut === "valide");
  const failedPayments = payments.filter((payment) => payment.statut === "echoue");
  const groupablePayments = payments.filter(isPaymentGroupable);
  const pendingTotal = pendingPayments.reduce((total, payment) => total + payment.montant_ttc, 0);
  const paidTotal = paidPayments.reduce((total, payment) => total + payment.montant_ttc, 0);
  const selectedTotal = payments
    .filter((payment) => selectedPaymentIds.includes(payment.id))
    .reduce((total, payment) => total + payment.montant_ttc, 0);
  const allGroupableSelected =
    groupablePayments.length > 0 &&
    groupablePayments.every((payment) => selectedPaymentIds.includes(payment.id));

  function togglePaymentSelection(paymentId: number) {
    setSelectedPaymentIds((current) =>
      current.includes(paymentId)
        ? current.filter((id) => id !== paymentId)
        : [...current, paymentId],
    );
  }

  function toggleAllGroupable() {
    if (allGroupableSelected) {
      setSelectedPaymentIds([]);
      return;
    }
    setSelectedPaymentIds(groupablePayments.map((payment) => payment.id));
  }

  return (
    <>
      <PageHeader
        title={isAdmin ? "Paiements" : "Mes paiements"}
        description={
          isAdmin
            ? "Suivi des paiements Stripe, factures et commandes de la plateforme."
            : "Reglez vos reservations et retrouvez le statut de vos paiements Stripe."
        }
        actions={
          <div className="button-row">
            {!isAdmin && selectedPaymentIds.length >= 2 ? (
              <button
                className="button button--accent"
                type="button"
                onClick={handleGroupPay}
                disabled={groupRedirecting}
              >
                {groupRedirecting
                  ? "Redirection..."
                  : `Payer la sélection (${formatCurrency(selectedTotal)})`}
              </button>
            ) : null}
            <button className="button button--ghost" type="button" onClick={loadPayments}>
              Recharger
            </button>
          </div>
        }
      />

      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <div className="stat-grid">
        <StatCard label="En attente" value={String(pendingPayments.length)} helper={formatCurrency(pendingTotal)} />
        <StatCard label="Payes" value={String(paidPayments.length)} helper={formatCurrency(paidTotal)} />
        <StatCard label="Echoues" value={String(failedPayments.length)} helper="A relancer si besoin" />
        <StatCard label="Groupables" value={String(groupablePayments.length)} helper="Selection multiple" />
      </div>

      <SectionCard title="Historique des paiements" subtitle="Stripe Checkout et facturation">
        {loading ? (
          <p className="muted">Chargement...</p>
        ) : payments.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {!isAdmin ? (
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Sélectionner tous les paiements groupables"
                        checked={allGroupableSelected}
                        onChange={toggleAllGroupable}
                        disabled={!groupablePayments.length}
                      />
                    </th>
                  ) : null}
                  <th>Reference</th>
                  {isAdmin ? <th>Compte</th> : null}
                  <th>Description</th>
                  <th>Montant TTC</th>
                  <th>Statut</th>
                  <th>Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    {!isAdmin ? (
                      <td data-label="Sélection">
                        {isPaymentGroupable(payment) ? (
                          <input
                            type="checkbox"
                            aria-label={`Sélectionner le paiement PAY-${payment.id}`}
                            checked={selectedPaymentIds.includes(payment.id)}
                            onChange={() => togglePaymentSelection(payment.id)}
                          />
                        ) : (
                          <span className="muted">-</span>
                        )}
                      </td>
                    ) : null}
                    <td data-label="Reference">PAY-{payment.id}</td>
                    {isAdmin ? <td data-label="Compte">{payment.utilisateur || `#${payment.utilisateur_id}`}</td> : null}
                    <td data-label="Description">{payment.description || payment.type}</td>
                    <td data-label="Montant TTC">{formatCurrency(payment.montant_ttc)}</td>
                    <td data-label="Statut"><StatusBadge value={payment.statut} /></td>
                    <td data-label="Date">{formatDateTime(payment.created_at)}</td>
                    <td data-label="Action">
                      {payment.statut === "en_attente" || payment.statut === "echoue" ? (
                        <div className="table-actions">
                          {!isAdmin ? (
                            <button
                              className="button button--small button--accent"
                              type="button"
                              onClick={() => handlePay(payment.id)}
                              disabled={redirectingId === payment.id || cancelingId === payment.id}
                            >
                              {redirectingId === payment.id ? "Redirection..." : "Payer"}
                            </button>
                          ) : null}
                          <button
                            className="button button--small button--danger"
                            type="button"
                            onClick={() => handleCancel(payment.id)}
                            disabled={cancelingId === payment.id || redirectingId === payment.id}
                          >
                            {cancelingId === payment.id ? "Annulation..." : "Annuler"}
                          </button>
                        </div>
                      ) : payment.statut === "annule" ? (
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
            description={isAdmin ? "Aucun paiement client n'est encore enregistre." : "Reserve une offre du catalogue pour generer un paiement Stripe."}
          />
        )}
      </SectionCard>
    </>
  );
}

function isPaymentGroupable(payment: PaiementSummary) {
  return payment.statut === "en_attente" || payment.statut === "echoue";
}
