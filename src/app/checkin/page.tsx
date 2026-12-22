"use client";

import Link from "next/link";
import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  QrCode,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

interface OrganiserEventOption {
  id: string;
  title: string;
}

interface VerificationResult {
  valid: boolean;
  status: string;
  message?: string;
  error?: string;
  ticket?: {
    code: string;
    attendeeName: string;
    attendeeEmail: string;
    ticketType: string;
    eventTitle: string;
    checkedInAt?: string | null;
  };
}

export default function CheckInPage() {
  const { user, loading: authLoading } = useAuth();
  const [events, setEvents] = useState<OrganiserEventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [history, setHistory] = useState<VerificationResult[]>([]);

  // Camera scanner state
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedRef = useRef<string>("");

  useEffect(() => {
    if (authLoading || user?.role !== "ORGANISER") return;
    (async () => {
      try {
        const res = await fetch("/api/dashboard", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setEvents(
            (data.events ?? []).map((e: { id: string; title: string }) => ({
              id: e.id,
              title: e.title,
            }))
          );
        }
      } catch {
        // Ignore
      }
    })();
  }, [user, authLoading]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const verifyCode = useCallback(
    async (rawCode: string) => {
      const cleaned = rawCode.trim().toUpperCase();
      if (!cleaned) return;
      setVerifying(true);

      try {
        const res = await fetch("/api/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: cleaned,
            ...(selectedEventId ? { eventId: selectedEventId } : {}),
          }),
        });
        const data = (await res.json()) as VerificationResult;
        setResult(data);
        setHistory((prev) => [data, ...prev].slice(0, 10));
        if (data.valid) {
          setCode("");
        }
      } catch {
        setResult({
          valid: false,
          status: "ERROR",
          error: "Network error while verifying ticket",
        });
      } finally {
        setVerifying(false);
      }
    },
    [selectedEventId]
  );

  const startCamera = async () => {
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraOn(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        "Could not access camera. Allow camera permission or enter the ticket code manually."
      );
      setCameraOn(false);
    }
  };

  // Continuous QR frame scanner loop
  useEffect(() => {
    if (!cameraOn) return;
    let rafId = 0;

    const scanFrame = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const qr = jsQR(imageData.data, imageData.width, imageData.height);
          if (qr?.data && qr.data !== lastScannedRef.current) {
            lastScannedRef.current = qr.data;
            setCode(qr.data.toUpperCase());
            verifyCode(qr.data);
            setTimeout(() => {
              lastScannedRef.current = "";
            }, 3000);
          }
        }
      }
      rafId = requestAnimationFrame(scanFrame);
    };

    rafId = requestAnimationFrame(scanFrame);
    return () => cancelAnimationFrame(rafId);
  }, [cameraOn, verifyCode]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="h-64 animate-pulse rounded-2xl bg-white border border-slate-200" />
      </div>
    );
  }

  if (!user || user.role !== "ORGANISER") {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center sm:px-6">
        <h1 className="text-xl font-bold text-slate-900">Organiser Access Only</h1>
        <p className="mt-2 text-sm text-slate-600">
          Log in as an event organiser to scan and verify attendee tickets.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-block rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Door Check-in Portal</h1>
          <p className="text-sm text-slate-600">
            Scan an attendee&apos;s QR code or enter their unique code. Each ticket can
            be used once.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Back to Dashboard
        </Link>
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Filter by Event (Optional)
            </label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
            >
              <option value="">Any of my events</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            verifyCode(code);
          }}
          className="mt-4 flex flex-col gap-3 sm:flex-row"
        >
          <div className="relative flex-1">
            <QrCode className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Enter ticket code e.g. FLA-TECH-2027"
              className="w-full rounded-xl border border-slate-200 py-3 pl-11 pr-4 font-mono text-base font-bold uppercase tracking-wider text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          <button
            type="submit"
            disabled={verifying || !code.trim()}
            className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            {verifying ? "Checking..." : "Verify & Check In"}
          </button>
        </form>

        {/* Camera QR Scanner */}
        <div className="mt-5 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Camera QR Scanner
            </span>
            {cameraOn ? (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 cursor-pointer"
              >
                <CameraOff className="h-4 w-4" />
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Camera className="h-4 w-4 text-emerald-600" />
                Start QR Camera
              </button>
            )}
          </div>

          {cameraError && (
            <p className="mt-2 text-xs text-rose-600">{cameraError}</p>
          )}

          {cameraOn && (
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
              <video
                ref={videoRef}
                muted
                playsInline
                className="mx-auto max-h-64 w-full object-cover"
              />
              <canvas ref={canvasRef} className="hidden" />
            </div>
          )}
        </div>
      </div>

      {/* Verification banner */}
      {result && (
        <div
          className={`mt-6 rounded-2xl border p-5 shadow-sm ${
            result.valid
              ? "border-emerald-300 bg-emerald-50"
              : result.status === "ALREADY_USED"
                ? "border-amber-300 bg-amber-50"
                : "border-rose-300 bg-rose-50"
          }`}
        >
          <div className="flex items-start gap-3">
            {result.valid ? (
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
            ) : result.status === "ALREADY_USED" ? (
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />
            ) : (
              <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-700" />
            )}

            <div className="flex-1">
              <h2
                className={`text-base font-bold ${
                  result.valid
                    ? "text-emerald-900"
                    : result.status === "ALREADY_USED"
                      ? "text-amber-900"
                      : "text-rose-900"
                }`}
              >
                {result.valid ? result.message : result.error}
              </h2>

              {result.ticket && (
                <div className="mt-3 grid gap-2 rounded-xl bg-white/80 p-3 text-xs text-slate-700 sm:grid-cols-2">
                  <div>
                    <span className="text-slate-500">Ticket Code:</span>{" "}
                    <strong className="font-mono">{result.ticket.code}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Attendee:</span>{" "}
                    <strong>{result.ticket.attendeeName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Event:</span>{" "}
                    <strong>{result.ticket.eventTitle}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Tier:</span>{" "}
                    <strong>{result.ticket.ticketType}</strong>
                  </div>
                  {result.ticket.checkedInAt && (
                    <div className="sm:col-span-2 text-slate-500">
                      Check-in Timestamp:{" "}
                      <strong>
                        {new Intl.DateTimeFormat("en-KE", {
                          dateStyle: "medium",
                          timeStyle: "medium",
                        }).format(new Date(result.ticket.checkedInAt))}
                      </strong>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Recent check-in attempts */}
      {history.length > 0 && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Session Scan Log
          </h3>
          <div className="mt-3 space-y-2">
            {history.map((item, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-slate-900">
                    {item.ticket?.code || "Unknown"}
                  </span>{" "}
                  <span className="text-slate-600">
                    {item.ticket ? `· ${item.ticket.attendeeName}` : `· ${item.error}`}
                  </span>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 font-semibold ${
                    item.valid
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
