import { useEffect, useState } from "react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusBadge from "../components/StatusBadge";
import { formatDateTime } from "../lib/format";
import { notificationsApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { NotificationsResponse } from "../types/api";

export default function NotificationsPage() {
  const [data, setData] = useState<NotificationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadNotifications();
  }, []);

  async function loadNotifications() {
    setLoading(true);
    setError(null);

    try {
      const response = await notificationsApi.list();
      setData(response);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleMarkRead(id: number) {
    setError(null);
    setNotice(null);

    try {
      const response = await notificationsApi.markRead(id);
      setNotice(response.message);
      await loadNotifications();
      window.dispatchEvent(new Event("notifications:changed"));
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  async function handleMarkAll() {
    setError(null);
    setNotice(null);

    try {
      const response = await notificationsApi.markAllRead();
      setNotice(response.message);
      await loadNotifications();
      window.dispatchEvent(new Event("notifications:changed"));
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Lecture des notifications utilisateur et operations de marquage."
        actions={
          <div className="button-row">
            <button className="button button--ghost" type="button" onClick={loadNotifications}>
              Recharger
            </button>
            <button className="button" type="button" onClick={handleMarkAll}>
              Tout marquer comme lu
            </button>
          </div>
        }
      />

      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <SectionCard
        title="Boite de reception"
        subtitle="Messages et alertes du compte"
      >
        {loading ? (
          <p className="muted">Chargement...</p>
        ) : data?.notifications.length ? (
          <div className="stack">
            <div className="stat-inline">
              <span className="pill">{data.non_lues} non lues</span>
            </div>

            <ul className="list">
              {data.notifications.map((notification) => (
                <li className="list-item" key={notification.id}>
                  <div className="list-item__header">
                    <strong>{notification.titre}</strong>
                    <StatusBadge value={notification.lu ? "lue" : "non_lue"} />
                  </div>
                  <p>{notification.message}</p>
                  <div className="list-item__footer">
                    <p className="muted">{formatDateTime(notification.created_at)}</p>
                    {!notification.lu ? (
                      <button
                        className="button button--small button--ghost"
                        type="button"
                        onClick={() => handleMarkRead(notification.id)}
                      >
                        Marquer comme lue
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <EmptyState
            title="Aucune notification"
            description="Aucun message n'est disponible pour cet utilisateur."
          />
        )}
      </SectionCard>
    </>
  );
}
