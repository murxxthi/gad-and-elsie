"use client";

import { useState } from "react";
import { AlertCircle, Plus, Trash2, X } from "lucide-react";
import { EVENT_CATEGORIES } from "@/lib/validators";

export interface EditableTicketType {
  id?: string;
  name: string;
  price: number;
  capacity: number;
}

export interface EditableEvent {
  id?: string;
  title: string;
  description: string;
  category: string;
  date: string;
  venue: string;
  ticketTypes: EditableTicketType[];
}

interface EventFormModalProps {
  initialEvent?: EditableEvent | null;
  onClose: () => void;
  onSaved: () => void;
}

function toLocalDatetimeValue(iso?: string): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function EventFormModal({
  initialEvent,
  onClose,
  onSaved,
}: EventFormModalProps) {
  const isEditing = Boolean(initialEvent?.id);

  const [title, setTitle] = useState(initialEvent?.title || "");
  const [description, setDescription] = useState(initialEvent?.description || "");
  const [category, setCategory] = useState(initialEvent?.category || "Tech");
  const [date, setDate] = useState(toLocalDatetimeValue(initialEvent?.date));
  const [venue, setVenue] = useState(initialEvent?.venue || "");
  const [ticketTypes, setTicketTypes] = useState<EditableTicketType[]>(
    initialEvent?.ticketTypes?.length
      ? initialEvent.ticketTypes
      : [{ name: "Regular", price: 1000, capacity: 100 }]
  );

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const addTicketType = () => {
    setTicketTypes((prev) => [
      ...prev,
      { name: "VIP", price: 2500, capacity: 30 },
    ]);
  };

  const removeTicketType = (idx: number) => {
    if (ticketTypes.length <= 1) return;
    setTicketTypes((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateTicketType = (
    idx: number,
    field: "name" | "price" | "capacity",
    value: string
  ) => {
    setTicketTypes((prev) =>
      prev.map((tt, i) => {
        if (i !== idx) return tt;
        if (field === "name") return { ...tt, name: value };
        return { ...tt, [field]: Number(value) || 0 };
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);

    try {
      const payload = {
        title,
        description,
        category,
        date: new Date(date).toISOString(),
        venue,
        ticketTypes: ticketTypes.map((tt) => ({
          ...(tt.id ? { id: tt.id } : {}),
          name: tt.name,
          price: Number(tt.price),
          capacity: Number(tt.capacity),
        })),
      };

      const url = isEditing ? `/api/events/${initialEvent!.id}` : "/api/events";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to save event");
        return;
      }

      onSaved();
    } catch {
      setError("Network error while saving event");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-900">
            {isEditing ? "Edit Event" : "Create New Event"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Event Title
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Nairobi DevFest 2027"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              >
                {EVENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Date &amp; Time
              </label>
              <input
                type="datetime-local"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Venue
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="e.g. KICC Amphitheatre, Nairobi"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Description
              </label>
              <textarea
                required
                minLength={10}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what attendees can expect..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Ticket types section */}
          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Ticket Types</h3>
                <p className="text-xs text-slate-500">
                  Define tiers, KES prices, and maximum ticket capacities.
                </p>
              </div>
              <button
                type="button"
                onClick={addTicketType}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Tier
              </button>
            </div>

            <div className="mt-3 space-y-2.5">
              {ticketTypes.map((tt, idx) => (
                <div
                  key={tt.id || idx}
                  className="grid grid-cols-12 items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <label className="block text-[11px] font-semibold uppercase text-slate-500">
                      Tier Name
                    </label>
                    <input
                      type="text"
                      required
                      value={tt.name}
                      onChange={(e) => updateTicketType(idx, "name", e.target.value)}
                      placeholder="Regular"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <label className="block text-[11px] font-semibold uppercase text-slate-500">
                      Price (KES)
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={tt.price}
                      onChange={(e) => updateTicketType(idx, "price", e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <label className="block text-[11px] font-semibold uppercase text-slate-500">
                      Capacity
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={tt.capacity}
                      onChange={(e) => updateTicketType(idx, "capacity", e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      disabled={ticketTypes.length <= 1}
                      onClick={() => removeTicketType(idx)}
                      aria-label="Remove ticket tier"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving..." : isEditing ? "Save Changes" : "Publish Event"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
