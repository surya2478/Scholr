"use client";

import { Card, Chip, Empty, ErrorNote } from "@/components/ui";
import type { Memory } from "@/lib/api";
import { shortDate } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { useLinkedStudent } from "@/lib/useStudent";

const TONE: Record<string, "good" | "warn" | "alert" | "brand" | "neutral"> = {
  strength: "good",
  difficulty: "warn",
  misconception: "alert",
  preference: "brand",
  note: "neutral",
};

export default function Notes() {
  const { id, query, has } = useLinkedStudent();
  const notes = useApi<Memory[]>(id && has("memory") ? `/memory?${query}` : null);

  const kindMeta: Record<string, { icon: string; label: string; tone: "good" | "warn" | "alert" | "brand" | "neutral"; bg: string }> = {
    strength: { icon: "💪", label: "Strength", tone: "good", bg: "bg-emerald-50/70 border-emerald-200/60" },
    difficulty: { icon: "🧗", label: "Challenge Area", tone: "warn", bg: "bg-amber-50/70 border-slate-200/80" },
    misconception: { icon: "🔍", label: "Misconception", tone: "alert", bg: "bg-rose-50/70 border-rose-200/60" },
    preference: { icon: "🎨", label: "Preference", tone: "brand", bg: "bg-purple-50/70 border-purple-200/60" },
    note: { icon: "📝", label: "Observation", tone: "neutral", bg: "bg-stone-50/70 border-stone-200/60" },
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Kinetic Studio Guardian header */}
      <section className="bento p-6 md:p-7">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Chip tone="brand">Study insights</Chip>
            <h1 className="text-[26px] md:text-[30px] font-extrabold tracking-tight text-[var(--color-ink)] leading-tight">
              Learning notes
            </h1>
            <p className="max-w-xl text-[15px] text-[var(--color-muted)] font-medium">
              Scholr continuously distils what helps your child learn best: core strengths, recurring misconceptions, and study preferences. Each note is grounded in actual practice evidence.
            </p>
          </div>
          <div className="soft-box p-4 shrink-0">
            <div className="text-[12px] font-bold text-[var(--color-muted)] uppercase tracking-wider">Evidence grounded</div>
            <div className="text-[15px] font-extrabold text-[var(--color-ink)] mt-0.5">Backed by real work</div>
            <div className="text-[12.5px] text-[var(--color-muted)] mt-0.5">Directly tied to step logs</div>
          </div>
        </div>
      </section>

      <Card
        title="Distilled Insights"
        subtitle="Opening this page is logged in the family transparency trail to preserve trust."
      >
        {!has("memory") && <Empty>Your parent account does not have permission to view learning notes.</Empty>}
        {notes.error ? <ErrorNote error={notes.error} /> : null}
        {notes.data?.length === 0 && (
          <Empty>No learning memory notes yet. They are synthesized after student study sessions are completed and summarized.</Empty>
        )}
        <ul className="flex flex-col gap-3">
          {notes.data?.map((n) => {
            const meta = kindMeta[n.kind] ?? { icon: "📌", label: n.kind, tone: "neutral", bg: "bg-white border-line-soft" };
            return (
              <li
                key={n.id}
                className={`flex flex-col gap-2 rounded-2xl border p-4 shadow-xs transition hover:shadow-sm ${meta.bg}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-base">{meta.icon}</span>
                    <Chip tone={meta.tone}>{meta.label}</Chip>
                  </div>
                  <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-muted shadow-xs">
                    📅 {shortDate(n.updated_at)}
                  </span>
                </div>
                <p className="font-medium text-sm text-ink leading-relaxed pl-1">
                  {n.statement}
                </p>
                <div className="flex items-center justify-between pt-1 text-[11px] text-muted pl-1 border-t border-line-soft/60">
                  <span className="font-semibold text-ink-2">
                    🎯 Supported by {n.evidence_count} piece{n.evidence_count === 1 ? "" : "s"} of session evidence
                  </span>
                  <span className="text-[10px] text-muted">Audited insight</span>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
