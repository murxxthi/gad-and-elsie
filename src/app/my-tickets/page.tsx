"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Copy,
  Mail,
  MapPin,
  Ticket,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

interface TicketItem {
  id: string;
  code: string;
  qrDataUrl: string;
  checkedIn: boolean;
  checkedInAt?: string | null;
  event: {
    id: string;
    title: string;
    date: string;
    venue: string;
    category: string;
  };
  ticketType: {
    id: string;
    name: string;
    price: number;
  };
  order: {
    id: string;
    mpesaReceiptNumber?: string | null;
    totalAmount: number;
    emailSent: boolean;
    emailPreview?: string | null;
    createdAt: string;
  };
}

export default function MyTicketsPage() {
  const { user, loading: authLoading } = useAuth();
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [previewEmail, setPreviewEmail] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;

    fetch("/api/tickets", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { tickets: [] }))
      .then((data) => {
        if (active) setTickets(data.tickets ?? []);
      })
      .catch((err) => {
        console.error("Failed to load tickets:", err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, authLoading]);

  const isLoading = authLoading || (Boolean(user) && loading);

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center sm:px-6">
        <Ticket className="mx-auto h-10 w-10 text-emerald-600" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">
          Log in to view your tickets
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          All your confirmed M-Pesa QR tickets are saved in your account.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-block rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Tickets</h1>
          <p className="text-sm text-slate-600">
            Show your QR code or unique ticket code at the event entrance.
          </p>
        </div>
        <Link
          href="/"
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Browse More Events
        </Link>
      </div>

      {tickets.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Ticket className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">No tickets yet</h2>
          <p className="mt-1 text-sm text-slate-500">
            Once you complete an M-Pesa booking, your QR tickets will appear here.
          </p>
          <Link
            href="/"
            className="mt-5 inline-block rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Explore Upcoming Events
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {tickets.map((t) => {
            const eventDate = new Intl.DateTimeFormat("en-KE", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(t.event.date));

            return (
              <div
                key={t.id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        {t.ticketType.name}
                      </span>
                      <h2 className="mt-2 text-lg font-bold text-slate-900">
                        {t.event.title}
                      </h2>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        t.checkedIn
                          ? "bg-slate-100 text-slate-600"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t.checkedIn ? "Checked In" : "Valid"}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-emerald-600" />
                      <span>{eventDate}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-emerald-600" />
                      <span>{t.event.venue}</span>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-col items-center gap-4 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:flex-row">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={t.qrDataUrl}
                      alt={`QR code for ${t.code}`}
                      className="h-32 w-32 rounded-lg border border-slate-200 bg-white p-1"
                    />
                    <div className="flex-1 text-center sm:text-left">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Unique Ticket Code
                      </div>
                      <div className="mt-1 font-mono text-xl font-bold tracking-wider text-slate-900">
                        {t.code}
                      </div>
                      <button
                        type="button"
                        onClick={() => copyCode(t.code)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedCode === t.code ? "Copied!" : "Copy Code"}
                      </button>
                      {t.checkedIn && t.checkedInAt && (
                        <div className="mt-2 text-[11px] text-slate-500">
                          Scanned at{" "}
                          {new Intl.DateTimeFormat("en-KE", {
                            dateStyle: "short",
                            timeStyle: "short",
                          }).format(new Date(t.checkedInAt))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-500">
                  <span>
                    M-Pesa:{" "}
                    <strong className="font-mono text-slate-700">
                      {t.order.mpesaReceiptNumber || "Confirmed"}
                    </strong>
                  </span>
                  {t.order.emailPreview && (
                    <button
                      type="button"
                      onClick={() => setPreviewEmail(t.order.emailPreview || null)}
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline cursor-pointer"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Email Receipt Log
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewEmail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Email Delivery Record
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Confirmation email metadata sent to your account address:
            </p>
            <pre className="mt-3 max-h-64 overflow-auto rounded-xl bg-slate-900 p-3 text-xs text-emerald-300">
              {(() => {
                try {
                  return JSON.stringify(JSON.parse(previewEmail), null, 2);
                } catch {
                  return previewEmail;
                }
              })()}
            </pre>
            <button
              type="button"
              onClick={() => setPreviewEmail(null)}
              className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
