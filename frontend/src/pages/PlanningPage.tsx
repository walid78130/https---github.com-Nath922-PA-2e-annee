import { useEffect, useMemo, useState } from "react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import StatusBadge from "../components/StatusBadge";
import { formatDateTime } from "../lib/format";
import { evenementsApi } from "../services/api";
import { extractErrorMessage } from "../services/http";
import type { InscriptionEvenement } from "../types/api";

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, months: number) {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

function sameDay(first: Date, second: Date) {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

function buildCalendarDays(month: Date) {
  const firstDay = startOfMonth(month);
  const mondayBasedIndex = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(firstDay);
  gridStart.setDate(firstDay.getDate() - mondayBasedIndex);

  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(gridStart);
    day.setDate(gridStart.getDate() + index);
    return day;
  });
}

function formatMonthTitle(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function getWeekDays(locale = "fr-FR") {
  const firstMonday = new Date(Date.UTC(2026, 0, 5));
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(firstMonday);
    day.setUTCDate(firstMonday.getUTCDate() + index);
    return new Intl.DateTimeFormat(locale, { weekday: "short" }).format(day);
  });
}

export default function PlanningPage() {
  const [inscriptions, setInscriptions] = useState<InscriptionEvenement[]>([]);
  const [currentMonth, setCurrentMonth] = useState(startOfMonth(new Date()));
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPlanning();
  }, []);

  async function loadPlanning() {
    setLoading(true);
    setError(null);

    try {
      const data = await evenementsApi.listMineRegistrations();
      setInscriptions(data);

      const firstEvent = data.find((inscription) => inscription.evenement)?.evenement;
      if (firstEvent) {
        setCurrentMonth(startOfMonth(new Date(firstEvent.date_debut)));
      }
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleCancelRegistration(evenementId: number) {
    setNotice(null);
    setError(null);

    try {
      const response = await evenementsApi.cancelRegistration(evenementId);
      setNotice(response.message);
      await loadPlanning();
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    }
  }

  const calendarDays = useMemo(() => buildCalendarDays(currentMonth), [currentMonth]);
  const weekDays = useMemo(() => getWeekDays(), []);
  const today = new Date();
  const monthEvents = inscriptions.filter((inscription) => inscription.evenement);

  return (
    <>
      <PageHeader
        title="Planning"
        description="Calendrier personnel de tes ateliers, formations et rendez-vous."
        actions={
          <button className="button button--ghost" type="button" onClick={loadPlanning}>
            Recharger
          </button>
        }
      />

      {notice ? <p className="banner banner--success">{notice}</p> : null}
      {error ? <p className="banner banner--error">{error}</p> : null}

      <section className="calendar-card">
        <div className="calendar-toolbar">
          <div>
            <p className="calendar-eyebrow">Mes inscriptions</p>
            <h3>{formatMonthTitle(currentMonth)}</h3>
          </div>
          <div className="calendar-controls">
            <button
              className="button button--small button--ghost"
              type="button"
              onClick={() => setCurrentMonth(addMonths(currentMonth, -1))}
            >
              Precedent
            </button>
            <button
              className="button button--small button--ghost"
              type="button"
              onClick={() => setCurrentMonth(startOfMonth(new Date()))}
            >
              Aujourd'hui
            </button>
            <button
              className="button button--small button--ghost"
              type="button"
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
            >
              Suivant
            </button>
          </div>
        </div>

        {loading ? (
          <p className="muted">Chargement du planning...</p>
        ) : monthEvents.length ? (
          <div className="calendar-grid" aria-label="Calendrier mensuel">
            {weekDays.map((day) => (
              <div className="calendar-weekday" key={day}>
                {day}
              </div>
            ))}

            {calendarDays.map((day) => {
              const dayEvents = monthEvents.filter((inscription) =>
                sameDay(new Date(inscription.evenement!.date_debut), day),
              );
              const isOutsideMonth = day.getMonth() !== currentMonth.getMonth();
              const isToday = sameDay(day, today);

              return (
                <div
                  className={[
                    "calendar-day",
                    isOutsideMonth ? "calendar-day--muted" : "",
                    isToday ? "calendar-day--today" : "",
                  ].join(" ")}
                  key={day.toISOString()}
                >
                  <div className="calendar-day__number">{day.getDate()}</div>
                  <div className="calendar-day__events">
                    {dayEvents.map((inscription) => (
                      <article className="calendar-event" key={inscription.id}>
                        <div className="calendar-event__head">
                          <span>{formatTime(inscription.evenement!.date_debut)}</span>
                          <StatusBadge value={inscription.statut} />
                        </div>
                        <strong>{inscription.evenement!.titre}</strong>
                        <p>{formatDateTime(inscription.evenement!.date_debut)}</p>
                        <button
                          className="button button--small button--danger"
                          type="button"
                          onClick={() => handleCancelRegistration(inscription.evenement_id)}
                        >
                          Se desinscrire
                        </button>
                      </article>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="Aucun evenement inscrit"
            description="Inscris-toi a un evenement pour le voir apparaitre dans ton planning."
          />
        )}
      </section>
    </>
  );
}
