"use client";

import Link from "next/link";
import { StreamSection } from "@/components/learn/Streams";
import { ErrorNote } from "@/components/ui";
import type { Stream } from "@/lib/api";
import { useApi } from "@/lib/useApi";

// Learn: every stream and subject, from the subject configs (docs/STUDENT-APP.md, AC-U1).
export default function Learn() {
  const streams = useApi<Stream[]>("/learn/streams");
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-[var(--color-ink)]">Your Subjects</h1>
          <p className="mt-0.5 text-[13.5px] font-medium text-[var(--color-muted)]">
            Cambridge IGCSE Extended &amp; IIT Foundation · Pick any subject for revision notes, flashcards &amp; topic questions
          </p>
        </div>
        <Link
          href="/student/iit"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--color-line)] px-4 py-2 text-xs font-extrabold transition hover:opacity-90"
          style={{ background: "var(--color-warn-soft)", color: "var(--color-warn)" }}
        >
          <span>🏛️</span>
          <span>Open IIT Classes Bridge →</span>
        </Link>
      </div>
      {streams.error ? <ErrorNote error={streams.error} /> : null}
      {streams.loading && <p className="text-[14px] text-[var(--color-muted)]">Loading subjects…</p>}
      {(streams.data ?? []).map((stream) => (
        <StreamSection key={stream.key} stream={stream} />
      ))}
    </div>
  );
}
