"use client";

import { useMe } from "@/components/AppShell";
import { Card, Chip, Empty } from "@/components/ui";
import { SCOPE_LABELS } from "@/lib/format";

// AC-S6: the student sees exactly what each linked guardian can see.
export default function Visibility() {
  const me = useMe();
  const guardians = me?.guardian_visibility ?? [];
  return (
    <div className="space-y-6 max-w-4xl">
      <section className="bento p-6 flex items-center gap-4">
        <div
          className="h-12 w-12 rounded-2xl flex items-center justify-center text-2xl shrink-0"
          style={{ background: "var(--color-brand-soft)" }}
          aria-hidden="true"
        >
          👁️
        </div>
        <div>
          <h1 className="text-2xl font-black tracking-tight text-[var(--color-ink)]">
            What My Parents See &amp; Privacy
          </h1>
          <p className="text-xs md:text-sm text-[var(--color-muted)] font-medium mt-0.5">
            Plain-English transparency on shared progress and oversight (no hidden surveillance).
          </p>
        </div>
      </section>

      <Card
        title="Linked Parent Accounts"
        subtitle="Every time a parent opens study chats or learning notes, it is audit-logged for your privacy"
      >
        {guardians.length === 0 && <Empty>No parent account is linked right now.</Empty>}
        <div className="space-y-3 pt-1">
          {guardians.map((g) => (
            <div
              key={g.guardian_name}
              className="soft-box flex flex-col gap-2.5 rounded-2xl p-4"
            >
              <div className="flex items-center justify-between">
                <div className="text-sm font-extrabold text-[var(--color-ink)] flex items-center gap-2">
                  <span>👨‍👩‍👧</span>
                  <span>{g.guardian_name}</span>
                </div>
                <span className="text-[11px] text-[var(--color-muted)] font-semibold">Active Guardian Scope</span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {g.scopes.map((s) => (
                  <Chip key={s} tone="brand">
                    {SCOPE_LABELS[s] ?? s}
                  </Chip>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div
          className="rounded-2xl border border-[var(--color-line)] p-4 text-xs leading-relaxed space-y-1 mt-2"
          style={{ background: "var(--color-warn-soft)", color: "var(--color-ink)" }}
        >
          <span className="font-extrabold flex items-center gap-1.5 text-sm" style={{ color: "var(--color-warn)" }}>
            <span>🛡️</span> Safety Guardrail Promise
          </span>
          <p className="text-[var(--color-ink-2)]">
            If you ever write something that sounds like you might be distressed or unsafe, the app offers immediate guidance and notifies your parent. That is to protect and care for you, never to spy or micromanage your learning.
          </p>
        </div>
      </Card>
    </div>
  );
}
