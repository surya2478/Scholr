"use client";

import Link from "next/link";
import { useState } from "react";
import type { Topic } from "@/lib/api";
import { useApi } from "@/lib/useApi";

// Quick recall (Kinetic Studio mockup): one key term from the topic she is about to study, from its stored lesson.
// Reading the topic is a plain GET: no lesson is written and nothing is recorded, so flipping cards counts for nothing
// in her progress — mastery only ever comes from marked answers.
export function QuickRecall({ objectiveId }: { objectiveId: string | null }) {
  const topic = useApi<Topic>(objectiveId ? `/learn/objectives/${objectiveId}` : null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const terms = topic.data?.lesson?.key_terms ?? [];
  const code = topic.data?.objective.code;
  const term = terms.length > 0 ? terms[index % terms.length] : null;

  return (
    <div className="bento flex h-full flex-col justify-between gap-3 p-5">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-[var(--color-pink-soft,#FCEBF3)] px-2.5 py-0.5 text-[12px] font-extrabold uppercase text-[#DB2777]">
          ⚡ Quick Recall
        </span>
        {term && <span className="font-mono text-[12px] text-[var(--color-muted)]">Tap to flip</span>}
      </div>

      {term ? (
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-live="polite"
          className="flex min-h-[150px] flex-1 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[var(--color-brand)] bg-[var(--color-tile)] p-5 text-center"
        >
          <span className="text-[12px] font-extrabold uppercase tracking-wider text-[var(--color-brand)]">
            {flipped ? "Meaning" : `Term${code ? ` · ${code}` : ""}`}
          </span>
          {flipped ? (
            <span className="text-[14px] font-bold leading-relaxed text-[var(--color-ink)]">{term.meaning}</span>
          ) : (
            <span className="text-[20px] font-black text-[var(--color-ink)]">{term.term}</span>
          )}
          <span className="text-[12px] text-[var(--color-muted)]">
            {flipped ? "Tap to flip back" : "Recall it, then tap to check"}
          </span>
        </button>
      ) : (
        <div className="flex min-h-[150px] flex-1 items-center justify-center rounded-2xl border-2 border-dashed border-[var(--color-line)] bg-[var(--color-tile)] p-5 text-center text-[13px] text-[var(--color-muted)]">
          {topic.loading ? "Loading a key term…" : "Key terms appear here once your next topic's lesson is written."}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        {terms.length > 1 ? (
          <button
            type="button"
            onClick={() => {
              setIndex((i) => i + 1);
              setFlipped(false);
            }}
            className="cursor-pointer text-[13px] font-bold text-[var(--color-ink-2)] hover:underline"
          >
            Next term ({(index % terms.length) + 1} of {terms.length})
          </button>
        ) : (
          <span />
        )}
        <Link href="/student/practice/daily" className="text-[14px] font-bold text-[var(--color-brand)] hover:underline">
          Open today&apos;s full set →
        </Link>
      </div>
    </div>
  );
}
