"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  MapPin,
  Search,
  Sparkles,
  Ticket,
  Users,
} from "lucide-react";
import { EVENT_CATEGORIES } from "@/lib/validators";
import { useAuth } from "@/components/AuthProvider";

interface EventTicketType {
  id: string;
  name: string;
  price: number;
  capacity: number;
  soldCount: number;
  remaining: number;
}

interface EventSummary {
  id: string;
  title: string;
  description: string;
  category: string;
  date: string;
  venue: string;
  imageUrl?: string | null;
  organiser: { id: string; name: string };
  ticketTypes: EventTicketType[];
  totalCapacity: number;
  totalSold: number;
  totalRemaining: number;
  minPrice: number;
}

export default function HomePage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [dateFilter, setDateFilter] = useState("all");

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set("q", search.trim());
        if (category !== "All") params.set("category", category);
        if (dateFilter !== "all") params.set("date", dateFilter);

        const res = await fetch(`/api/events?${params.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          setEvents(data.events ?? []);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          console.error("Failed to fetch events:", err);
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, category, dateFilter]);

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat("en-KE", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Hero section */}
      <section className="relative overflow-hidden rounded-3xl bg-slate-900 px-6 py-10 text-white shadow-lg sm:px-10 sm:py-12">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
            <Sparkles className="h-3.5 w-3.5" />
            Instant M-Pesa Checkout &amp; QR Entry
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
            Discover &amp; Book Upcoming Events Effortlessly
          </h1>
          <p className="mt-3 text-sm text-slate-300 sm:text-base">
            Browse local concerts, tech summits, workshops, and meetups. Pay securely via
            M-Pesa and get your unique QR code ticket delivered to your account and email.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="#upcoming-events"
              className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition"
            >
              Browse Events
            </a>
            {user?.role === "ORGANISER" ? (
              <Link
                href="/dashboard"
                className="rounded-xl border border-slate-700 bg-slate-800/80 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition"
              >
                Organiser Dashboard
              </Link>
            ) : (
              <Link
                href="/signup"
                className="rounded-xl border border-slate-700 bg-slate-800/80 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition"
              >
                Host an Event
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Search and filter controls */}
      <section id="upcoming-events" className="mt-8 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events by title, venue, or description..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter events by date"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="all">All upcoming dates</option>
            <option value="today">Today</option>
            <option value="week">Next 7 days</option>
            <option value="month">Next 30 days</option>
          </select>
        </div>

        {/* Category pills */}
        <div className="flex flex-wrap gap-2">
          {["All", ...EVENT_CATEGORIES].map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      {/* Events grid */}
      <section className="mt-6">
        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
              />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <CalendarDays className="mx-auto h-10 w-10 text-slate-300" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              No matching upcoming events
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Try clearing your search or switching the category/date filter.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => {
              const soldOut = ev.totalRemaining === 0;
              return (
                <article
                  key={ev.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        {ev.category}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          soldOut
                            ? "bg-rose-50 text-rose-700"
                            : ev.totalRemaining <= 10
                              ? "bg-amber-50 text-amber-700"
                              : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {soldOut ? "Sold Out" : `${ev.totalRemaining} left`}
                      </span>
                    </div>

                    <h2 className="mt-3 text-lg font-bold text-slate-900 line-clamp-2">
                      {ev.title}
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-600 line-clamp-2">
                      {ev.description}
                    </p>

                    <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <CalendarDays className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{formatDate(ev.date)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span className="truncate">{ev.venue}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>Hosted by {ev.organiser.name}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
                    <div>
                      <div className="text-[11px] uppercase tracking-wide text-slate-500">
                        From
                      </div>
                      <div className="text-base font-bold text-slate-900">
                        KES {ev.minPrice.toLocaleString()}
                      </div>
                    </div>
                    <Link
                      href={`/events/${ev.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 transition"
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      {soldOut ? "View Event" : "Book Tickets"}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
