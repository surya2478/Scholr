"use client";

import { useState } from "react";
import { Button, Card, Chip, Empty, ErrorNote } from "@/components/ui";
import { api, type Incident } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { useLinkedStudent } from "@/lib/useStudent";

const SEVERITY: Record<number, { tone: "alert" | "warn" | "neutral"; label: string }> = {
  3: { tone: "alert", label: "High" },
  2: { tone: "warn", label: "Medium" },
  1: { tone: "neutral", label: "Low" },
};

function IncidentRow({ incident, onChange }: { incident: Incident; onChange: () => void }) {
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const severity = SEVERITY[incident.severity] ?? SEVERITY[1];

  async function update(status: "acknowledged" | "resolved") {
    setBusy(true);
    setError(null);
    try {
      await api(`/safety/incidents/${incident.id}`, { method: "PATCH", json: { escalation_status: status, notes: notes || null } });
      onChange();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const isResolved = incident.escalation_status === "resolved";

  return (
    <li className={`flex flex-col gap-3 rounded-2xl border p-4.5 transition shadow-xs ${
      isResolved ? "border-line-soft bg-white/60 opacity-80" : "border-slate-200 bg-gradient-to-r from-[#FFFDF9] to-[#FFF9F2]"
    }`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex items-center gap-2">
          <Chip tone={severity.tone}>{severity.label} Priority</Chip>
          <span className="font-bold text-ink text-base capitalize">{incident.category.replaceAll("_", " ")}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted">
          <span>🕒 {dateTime(incident.occurred_at)}</span>
          <span className={`rounded-full px-2.5 py-0.5 font-bold uppercase tracking-wider text-[10px] ${
            isResolved ? "bg-emerald-50 text-emerald-700" : "bg-amber-100 text-amber-800"
          }`}>
            {incident.escalation_status}
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-line-soft bg-white/90 p-3 text-xs text-ink-2">
        <span className="font-bold text-ink">Automated response:</span> {incident.action_taken.replaceAll("_", " ")}
      </div>

      {!isResolved && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            value={notes}
            maxLength={2000}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add parental resolution notes (optional)..."
            className="h-10 min-w-[240px] flex-1 rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink focus:border-brand focus:outline-none"
          />
          <Button variant="secondary" disabled={busy} onClick={() => update("acknowledged")}>
            Acknowledge
          </Button>
          <Button disabled={busy} onClick={() => update("resolved")}>
            Mark Resolved ✓
          </Button>
        </div>
      )}
      {error ? <ErrorNote error={error} /> : null}
    </li>
  );
}

export default function Safety() {
  const { id, query, has } = useLinkedStudent();
  const incidents = useApi<Incident[]>(id && has("safety") ? `/safety/incidents?${query}` : null);
  return (
    <div className="flex flex-col gap-6">
      {/* Kinetic Studio Guardian header */}
      <section className="bento p-6 md:p-7">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Chip tone="brand">Guardian safeguards</Chip>
            <h1 className="text-[26px] md:text-[30px] font-extrabold tracking-tight text-[var(--color-ink)] leading-tight">
              Safety &amp; wellbeing alerts
            </h1>
            <p className="max-w-xl text-[15px] text-[var(--color-muted)] font-medium">
              Scholr actively protects student wellbeing. If study interactions suggest distress or safety concerns, support is offered immediately and flagged here. Raw chat text is never exposed here to respect trust.
            </p>
          </div>
          <div className="soft-box p-4 shrink-0">
            <div className="text-[12px] font-bold text-[var(--color-muted)] uppercase tracking-wider">Privacy promise</div>
            <div className="text-[15px] font-extrabold text-[var(--color-ink)] mt-0.5">Child trust protected</div>
            <div className="text-[12.5px] text-[var(--color-muted)] mt-0.5">Audited parental escalation</div>
          </div>
        </div>
      </section>

      <Card
        title="Active & Past Alerts"
        subtitle="Opening this page is logged in the transparency audit trail to maintain reciprocal trust."
      >
        {!has("safety") && <Empty>Your account does not have access to safety alerts.</Empty>}
        {incidents.error ? <ErrorNote error={incidents.error} /> : null}
        {incidents.data?.length === 0 && (
          <div className="rounded-2xl border border-[var(--color-good)]/30 bg-[var(--color-good-soft)] p-6 text-center">
            <h3 className="font-extrabold text-[17px] text-[var(--color-good)]">All clear &amp; safe</h3>
            <p className="text-[14px] text-[var(--color-ink-2)] mt-1 max-w-md mx-auto">
              No safety or distress alerts have been detected. Scholr continues to guard study sessions quietly in the background.
            </p>
          </div>
        )}
        <ul className="flex flex-col gap-3">
          {incidents.data?.map((i) => <IncidentRow key={i.id} incident={i} onChange={() => void incidents.reload()} />)}
        </ul>
      </Card>
    </div>
  );
}
