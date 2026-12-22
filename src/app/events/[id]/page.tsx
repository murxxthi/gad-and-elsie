"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  Smartphone,
  Ticket,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

interface TicketTypeItem {
  id: string;
  name: string;
  price: number;
  capacity: number;
  soldCount: number;
  activePending: number;
  remaining: number;
}

interface EventDetail {
  id: string;
  title: string;
  description: string;
  category: string;
  date: string;
  venue: string;
  organiser: { id: string; name: string };
  ticketTypes: TicketTypeItem[];
  isOwner: boolean;
}

interface OrderState {
  id: string;
  status: "PENDING" | "PAID" | "FAILED" | "CANCELLED";
  paymentMode: string;
  totalAmount: number;
  phoneNumber: string;
  mpesaReceiptNumber?: string | null;
  failureReason?: string | null;
  emailSent?: boolean;
  emailPreview?: string | null;
  tickets?: Array<{ id: string; code: string }>;
}

export default function EventDetailPage() {
  const params = useParams<{ id: string }>();
  const eventId = params?.id;
  const { user } = useAuth();

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [selectedTypeId, setSelectedTypeId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [phoneOverride, setPhoneOverride] = useState<string | null>(null);
  const [eventPassed, setEventPassed] = useState(false);
  const phoneNumber = phoneOverride ?? user?.phone ?? "";

  const [bookingError, setBookingError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [order, setOrder] = useState<OrderState | null>(null);
  const [stkMessage, setStkMessage] = useState("");
  const [simulating, setSimulating] = useState(false);

  const loadEvent = useCallback(async () => {
    if (!eventId) return;
    try {
      const res = await fetch(`/api/events/${eventId}`, { cache: "no-store" });
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setEvent(data.event);
        setEventPassed(new Date(data.event.date).getTime() < Date.now());
        setSelectedTypeId((prev) => {
          if (prev && data.event.ticketTypes.some((t: TicketTypeItem) => t.id === prev)) {
            return prev;
          }
          const firstAvailable = data.event.ticketTypes.find(
            (t: TicketTypeItem) => t.remaining > 0
          );
          return firstAvailable?.id || data.event.ticketTypes[0]?.id || "";
        });
      }
    } catch (err) {
      console.error("Failed to fetch event:", err);
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (!eventId) return;
    let active = true;

    fetch(`/api/events/${eventId}`, { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 404) {
          setNotFound(true);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (!active) return;
          setEvent(data.event);
          setEventPassed(new Date(data.event.date).getTime() < Date.now());
          setSelectedTypeId((prev) => {
            if (
              prev &&
              data.event.ticketTypes.some((t: TicketTypeItem) => t.id === prev)
            ) {
              return prev;
            }
            const firstAvailable = data.event.ticketTypes.find(
              (t: TicketTypeItem) => t.remaining > 0
            );
            return firstAvailable?.id || data.event.ticketTypes[0]?.id || "";
          });
        }
      })
      .catch((err) => {
        console.error("Failed to fetch event:", err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [eventId]);

  // Poll Daraja sandbox order status automatically when awaiting phone PIN
  useEffect(() => {
    if (!order || order.status !== "PENDING" || order.paymentMode !== "DARAJA_SANDBOX") {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${order.id}?pollDaraja=true`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (data.order?.status !== "PENDING") {
            setOrder(data.order);
            loadEvent();
          }
        }
      } catch {
        // Ignore transient poll failure
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [order, loadEvent]);

  const selectedTicketType = useMemo(
    () => event?.ticketTypes.find((t) => t.id === selectedTypeId) ?? null,
    [event, selectedTypeId]
  );

  const maxQuantity = selectedTicketType
    ? Math.min(10, Math.max(1, selectedTicketType.remaining))
    : 1;

  const totalAmount = selectedTicketType ? selectedTicketType.price * quantity : 0;

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event || !selectedTicketType) return;
    setBookingError("");
    setSubmitting(true);

    try {
      const res = await fetch("/api/payments/mpesa/stkpush", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          ticketTypeId: selectedTicketType.id,
          quantity,
          phoneNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBookingError(data.error || "Could not start M-Pesa payment");
        loadEvent();
        return;
      }

      setOrder(data.order);
      setStkMessage(data.customerMessage || "M-Pesa STK Push initiated.");
      loadEvent();
    } catch {
      setBookingError("Network error while initiating payment.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateAction = async (action: "CONFIRM" | "FAIL") => {
    if (!order) return;
    setSimulating(true);
    setBookingError("");

    try {
      const res = await fetch("/api/payments/mpesa/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBookingError(data.error || "Simulation failed");
        return;
      }
      setOrder({ ...data.order, tickets: data.tickets });
      loadEvent();
    } catch {
      setBookingError("Network error while confirming payment.");
    } finally {
      setSimulating(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <h1 className="text-2xl font-bold text-slate-900">Event not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          This event may have been removed or the link is incorrect.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Events
        </Link>
      </div>
    );
  }

  const formattedDate = new Intl.DateTimeFormat("en-KE", {
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(event.date));

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        All upcoming events
      </Link>

      <div className="mt-5 grid gap-8 lg:grid-cols-3">
        {/* Left: Event info */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                {event.category}
              </span>
              {eventPassed && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  Past Event
                </span>
              )}
              {event.isOwner && (
                <Link
                  href="/dashboard"
                  className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Manage in Dashboard
                </Link>
              )}
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {event.title}
            </h1>

            <div className="mt-5 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-700 sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <div className="text-xs font-semibold uppercase text-slate-400">
                    Date &amp; Time
                  </div>
                  <div className="font-medium text-slate-900">{formattedDate}</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <div className="text-xs font-semibold uppercase text-slate-400">
                    Venue
                  </div>
                  <div className="font-medium text-slate-900">{event.venue}</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5 sm:col-span-2">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <div className="text-xs font-semibold uppercase text-slate-400">
                    Organiser
                  </div>
                  <div className="font-medium text-slate-900">{event.organiser.name}</div>
                </div>
              </div>
            </div>

            <div className="mt-6">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                About this event
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {event.description}
              </p>
            </div>
          </div>

          {/* Ticket tiers breakdown */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Ticket Tiers &amp; Capacity</h2>
            <div className="mt-4 divide-y divide-slate-100">
              {event.ticketTypes.map((tt) => (
                <div
                  key={tt.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{tt.name}</div>
                    <div className="text-xs text-slate-500">
                      {tt.remaining} of {tt.capacity} remaining
                      {tt.activePending > 0 ? ` (${tt.activePending} pending checkout)` : ""}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-slate-900">
                      KES {tt.price.toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Booking & M-Pesa Payment Panel */}
        <div className="lg:col-span-1">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-bold text-slate-900">M-Pesa Ticket Checkout</h2>
            </div>

            {bookingError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{bookingError}</span>
              </div>
            )}

            {/* Order result states */}
            {order?.status === "PAID" ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <div className="flex items-center gap-2 font-bold text-emerald-800">
                    <CheckCircle2 className="h-5 w-5" />
                    Payment Confirmed!
                  </div>
                  <p className="mt-1 text-xs text-emerald-700">
                    M-Pesa Receipt:{" "}
                    <span className="font-mono font-semibold">
                      {order.mpesaReceiptNumber}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-emerald-700">
                    {order.tickets?.length || quantity} ticket(s) issued and sent to{" "}
                    <span className="font-semibold">{user?.email}</span>.
                  </p>
                </div>

                {order.tickets && order.tickets.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-xs font-semibold uppercase text-slate-500">
                      Issued Ticket Codes
                    </div>
                    <ul className="mt-2 space-y-1">
                      {order.tickets.map((t) => (
                        <li
                          key={t.id}
                          className="font-mono text-sm font-bold text-slate-900"
                        >
                          {t.code}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  <Link
                    href="/my-tickets"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition"
                  >
                    <Ticket className="h-4 w-4" />
                    View QR Tickets
                  </Link>
                  <button
                    type="button"
                    onClick={() => setOrder(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Book another ticket
                  </button>
                </div>
              </div>
            ) : order?.status === "PENDING" ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-slate-900 p-4 text-white">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                      M-Pesa STK Push
                    </span>
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      {order.paymentMode === "DARAJA_SANDBOX"
                        ? "Daraja Sandbox"
                        : "Sandbox Simulator"}
                    </span>
                  </div>
                  <div className="mt-2 text-lg font-bold">
                    KES {order.totalAmount.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-300">
                    Phone: {order.phoneNumber}
                  </div>
                  <p className="mt-3 text-xs text-slate-300">{stkMessage}</p>
                </div>

                {order.paymentMode === "LOCAL_SIMULATOR" ? (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-600">
                      Simulate the attendee&apos;s M-Pesa PIN confirmation on their phone:
                    </p>
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => handleSimulateAction("CONFIRM")}
                      className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      {simulating ? "Confirming..." : "Confirm Payment (Simulate PIN)"}
                    </button>
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => handleSimulateAction("FAIL")}
                      className="w-full rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                    >
                      Cancel / Fail Payment
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                    <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                    <span>Waiting for M-Pesa PIN confirmation on your phone...</span>
                  </div>
                )}
              </div>
            ) : order?.status === "FAILED" ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                  <div className="font-bold">Payment Failed</div>
                  <p className="mt-1 text-xs">
                    {order.failureReason || "M-Pesa transaction was not completed."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOrder(null)}
                  className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Try Again
                </button>
              </div>
            ) : !user ? (
              <div className="mt-5 space-y-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                <p>Log in or sign up to book tickets and pay with M-Pesa.</p>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-center text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    Log in
                  </Link>
                  <Link
                    href="/signup"
                    className="rounded-xl bg-emerald-600 px-3 py-2 text-center text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Sign up
                  </Link>
                </div>
              </div>
            ) : eventPassed ? (
              <div className="mt-5 rounded-xl bg-slate-100 p-4 text-sm text-slate-600">
                Ticket sales are closed because this event has already started.
              </div>
            ) : (
              <form onSubmit={handleBook} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Select Ticket Type
                  </label>
                  <select
                    value={selectedTypeId}
                    onChange={(e) => {
                      setSelectedTypeId(e.target.value);
                      setQuantity(1);
                    }}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                  >
                    {event.ticketTypes.map((tt) => (
                      <option key={tt.id} value={tt.id} disabled={tt.remaining === 0}>
                        {tt.name} — KES {tt.price.toLocaleString()} (
                        {tt.remaining === 0 ? "Sold out" : `${tt.remaining} left`})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={maxQuantity}
                    disabled={!selectedTicketType || selectedTicketType.remaining === 0}
                    value={quantity}
                    onChange={(e) =>
                      setQuantity(
                        Math.max(1, Math.min(maxQuantity, Number(e.target.value) || 1))
                      )
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    M-Pesa Phone Number
                  </label>
                  <div className="relative mt-1.5">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={phoneNumber}
                      onChange={(e) => setPhoneOverride(e.target.value)}
                      placeholder="0712 345 678"
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                  <span className="text-xs font-semibold uppercase text-slate-500">
                    Total Payable
                  </span>
                  <span className="text-lg font-bold text-slate-900">
                    KES {totalAmount.toLocaleString()}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !selectedTicketType ||
                    selectedTicketType.remaining === 0
                  }
                  className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer"
                >
                  {submitting
                    ? "Sending STK Push..."
                    : selectedTicketType?.remaining === 0
                      ? "Sold Out"
                      : `Pay KES ${totalAmount.toLocaleString()} with M-Pesa`}
                </button>

                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    Tickets are issued and emailed only after M-Pesa confirmation.
                  </span>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
