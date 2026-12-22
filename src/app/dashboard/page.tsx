"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Plus,
  QrCode,
  Ticket,
  Trash2,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { EditableEvent, EventFormModal } from "@/components/EventFormModal";

interface DashboardEvent {
  id: string;
  title: string;
  description: string;
  category: string;
  date: string;
  venue: string;
  ticketsSold: number;
  totalCapacity: number;
  remainingCapacity: number;
  revenue: number;
  checkIns: number;
  ticketTypes: Array<{
    id: string;
    name: string;
    price: number;
    capacity: number;
    soldCount: number;
    remaining: number;
  }>;
  recentTickets: Array<{
    id: string;
    code: string;
    checkedIn: boolean;
    checkedInAt?: string | null;
    ticketTypeName: string;
    attendeeName: string;
    attendeeEmail: string;
  }>;
}

interface DashboardTotals {
  eventsCount: number;
  ticketsSold: number;
  totalCapacity: number;
  remainingCapacity: number;
  revenue: number;
  checkIns: number;
}

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [totals, setTotals] = useState<DashboardTotals | null>(null);
  const [events, setEvents] = useState<DashboardEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");
  const [modalEvent, setModalEvent] = useState<EditableEvent | null | undefined>(
    undefined
  );

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTotals(data.totals);
        setEvents(data.events ?? []);
      }
    } catch (err) {
      console.error("Failed to fetch dashboard:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || user?.role !== "ORGANISER") return;
    let active = true;

    fetch("/api/dashboard", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setTotals(data.totals);
          setEvents(data.events ?? []);
        }
      })
      .catch((err) => {
        console.error("Failed to fetch dashboard:", err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, authLoading]);

  const isLoading = authLoading || (user?.role === "ORGANISER" && loading);

  const handleDelete = async (ev: DashboardEvent) => {
    setActionError("");
    if (!confirm(`Delete "${ev.title}"? This action cannot be undone.`)) return;

    try {
      const res = await fetch(`/api/events/${ev.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Failed to delete event");
        return;
      }
      loadDashboard();
    } catch {
      setActionError("Network error while deleting event");
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!user || user.role !== "ORGANISER") {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center sm:px-6">
        <h1 className="text-xl font-bold text-slate-900">Organiser Access Only</h1>
        <p className="mt-2 text-sm text-slate-600">
          Log in with an Organiser account to publish events, track revenue, and verify
          tickets at the door.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-block rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Log in as Organiser
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Organiser Dashboard</h1>
          <p className="text-sm text-slate-600">
            Track ticket sales, remaining capacity, M-Pesa revenue, and door check-ins.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/checkin"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <QrCode className="h-4 w-4 text-emerald-600" />
            Door Check-in
          </Link>
          <button
            type="button"
            onClick={() => setModalEvent(null)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Create Event
          </button>
        </div>
      </div>

      {actionError && (
        <div className="mt-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Overall KPI cards */}
      {totals && (
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-500">
              <Banknote className="h-4 w-4 text-emerald-600" />
              Total Revenue
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              KES {totals.revenue.toLocaleString()}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-500">
              <Ticket className="h-4 w-4 text-emerald-600" />
              Tickets Sold
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {totals.ticketsSold}{" "}
              <span className="text-sm font-normal text-slate-500">
                / {totals.totalCapacity}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-500">
              <Users className="h-4 w-4 text-emerald-600" />
              Remaining Capacity
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {totals.remainingCapacity}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-500">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Door Check-ins
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {totals.checkIns}{" "}
              <span className="text-sm font-normal text-slate-500">
                / {totals.ticketsSold}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Per-event cards */}
      <div className="mt-8 space-y-6">
        {events.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <CalendarDays className="mx-auto h-10 w-10 text-slate-300" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              You haven&apos;t published any events yet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Create your first event to start selling M-Pesa tickets.
            </p>
            <button
              type="button"
              onClick={() => setModalEvent(null)}
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create Event
            </button>
          </div>
        ) : (
          events.map((ev) => {
            const pct =
              ev.totalCapacity > 0
                ? Math.min(100, Math.round((ev.ticketsSold / ev.totalCapacity) * 100))
                : 0;

            return (
              <section
                key={ev.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="border-b border-slate-100 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          {ev.category}
                        </span>
                        <span className="text-xs text-slate-500">
                          {new Intl.DateTimeFormat("en-KE", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          }).format(new Date(ev.date))}{" "}
                          &middot; {ev.venue}
                        </span>
                      </div>
                      <h2 className="mt-2 text-lg font-bold text-slate-900">
                        {ev.title}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/events/${ev.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Public Page
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          setModalEvent({
                            id: ev.id,
                            title: ev.title,
                            description: ev.description,
                            category: ev.category,
                            date: ev.date,
                            venue: ev.venue,
                            ticketTypes: ev.ticketTypes.map((t) => ({
                              id: t.id,
                              name: t.name,
                              price: t.price,
                              capacity: t.capacity,
                            })),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ev)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>

                  {/* Per-event 4 stats */}
                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="text-[11px] font-semibold uppercase text-slate-500">
                        Tickets Sold
                      </div>
                      <div className="mt-1 text-lg font-bold text-slate-900">
                        {ev.ticketsSold}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="text-[11px] font-semibold uppercase text-slate-500">
                        Remaining Capacity
                      </div>
                      <div className="mt-1 text-lg font-bold text-slate-900">
                        {ev.remainingCapacity}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="text-[11px] font-semibold uppercase text-slate-500">
                        Revenue
                      </div>
                      <div className="mt-1 text-lg font-bold text-emerald-700">
                        KES {ev.revenue.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="text-[11px] font-semibold uppercase text-slate-500">
                        Check-ins
                      </div>
                      <div className="mt-1 text-lg font-bold text-slate-900">
                        {ev.checkIns} / {ev.ticketsSold}
                      </div>
                    </div>
                  </div>

                  {/* Capacity bar */}
                  <div className="mt-4">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>Capacity filled</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Ticket tiers + recent tickets */}
                <div className="grid gap-6 bg-slate-50/50 p-5 sm:p-6 lg:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Ticket Tiers
                    </h3>
                    <div className="mt-2.5 space-y-2">
                      {ev.ticketTypes.map((tt) => (
                        <div
                          key={tt.id}
                          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                        >
                          <div>
                            <span className="font-semibold text-slate-900">
                              {tt.name}
                            </span>
                            <span className="ml-2 text-xs text-slate-500">
                              KES {tt.price.toLocaleString()}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-slate-700">
                            {tt.soldCount} / {tt.capacity} sold
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Recent Issued Tickets
                    </h3>
                    {ev.recentTickets.length === 0 ? (
                      <p className="mt-2.5 text-xs text-slate-500">
                        No tickets sold yet for this event.
                      </p>
                    ) : (
                      <div className="mt-2.5 max-h-44 space-y-2 overflow-y-auto pr-1">
                        {ev.recentTickets.map((t) => (
                          <div
                            key={t.id}
                            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs"
                          >
                            <div>
                              <div className="font-mono font-bold text-slate-900">
                                {t.code}
                              </div>
                              <div className="text-slate-500">
                                {t.attendeeName} &middot; {t.ticketTypeName}
                              </div>
                            </div>
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ${
                                t.checkedIn
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {t.checkedIn ? "Checked In" : "Pending"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            );
          })
        )}
      </div>

      {modalEvent !== undefined && (
        <EventFormModal
          initialEvent={modalEvent}
          onClose={() => setModalEvent(undefined)}
          onSaved={() => {
            setModalEvent(undefined);
            loadDashboard();
          }}
        />
      )}
    </div>
  );
}
