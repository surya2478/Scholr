"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { TryQuestion } from "@/components/learn/TryQuestion";
import { Chip, Empty, ErrorNote } from "@/components/ui";
import type { PastPaperItem, PastPapers } from "@/lib/api";
import { tutorHref } from "@/lib/tutor";
import { useApi } from "@/lib/useApi";

const SERIES_NAMES: Record<string, string> = { FM: "Feb/March", MJ: "May/June", ON: "Oct/Nov" };

function seriesName(series: string | null): string {
  if (!series || series.length !== 4) return series ?? "";
  return `${SERIES_NAMES[series.slice(0, 2)] ?? series.slice(0, 2)} 20${series.slice(2)}`;
}

function LastTry({ item }: { item: PastPaperItem }) {
  if (item.last_status === null) return null;
  if (item.last_status === "answered") return <Chip tone="brand">Answered</Chip>;
  // A provisional mark has no number for her (AC-E6).
  if (item.last_status === "provisional") return <Chip tone="warn">Waiting for a check</Chip>;
  const score = `${item.last_marks ?? 0}/${item.marks}`;
  return (
    <Chip tone={item.last_marks === item.marks ? "good" : "neutral"}>Score: {score}</Chip>
  );
}

export default function PastPaperHub() {
  const { id } = useParams<{ id: string }>();
  const hub = useApi<PastPapers>(`/learn/subjects/${id}/past-papers`);
  const [series, setSeries] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [expandAll, setExpandAll] = useState(false);
  const data = hub.data;

  return (
    <div className="space-y-5">
      <Link href={`/student/learn/subject/${id}`} className="text-xs font-bold text-[var(--color-brand)] hover:underline">
        ← Back to {data?.subject.name ?? "Subject Syllabus"}
      </Link>

      {/* Kinetic Studio Header */}
      <section className="bento p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Chip tone="brand">
              📝 Chapter-by-chapter past-paper hub{data?.subject.syllabus_code ? ` · ${data.subject.syllabus_code}` : ""}
            </Chip>
            <h1 className="text-2xl md:text-3xl font-black text-[var(--color-ink)] tracking-tight">
              {data?.subject.name ?? "Subject"}: Past-Paper Questions
            </h1>
            <p className="text-xs md:text-sm text-[var(--color-muted)] font-medium">
              Every verified Cambridge past-paper question organized by syllabus chapter.
              {data ? ` (${data.attempted} of ${data.total} attempted)` : ""}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setExpandAll((v) => !v)}
            className="rounded-xl border border-[var(--color-line)] bg-[var(--color-tile)] hover:border-[var(--color-brand)] px-3.5 py-2 text-xs font-bold text-[var(--color-ink)] cursor-pointer transition"
          >
            {expandAll ? "Collapse chapters ▲" : "Expand all chapters ▼"}
          </button>
        </div>
      </section>

      {hub.error ? <ErrorNote error={hub.error} /> : null}
      {data && data.total === 0 && <Empty>No past-paper questions for this subject yet.</Empty>}

      {data && data.series.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {[null, ...data.series].map((s) => (
            <button
              key={s ?? "all"}
              type="button"
              onClick={() => setSeries(s)}
              className={`topic-part cursor-pointer ${series === s ? "active" : ""}`}
            >
              {s ? seriesName(s) : "All Exam Series"}
            </button>
          ))}
        </div>
      )}

      {data?.chapters.map((chapter) => {
        const items = chapter.items.filter((i) => series === null || i.series === series);
        if (items.length === 0) return null;
        const key = chapter.id ?? "untagged";
        const tried = items.filter((i) => i.last_status !== null).length;
        const isOpen = expandAll || open === key;
        return (
          <div key={key} className="bento overflow-hidden">
            <button
              type="button"
              onClick={() => setOpen((v) => (v === key ? null : key))}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer"
              aria-expanded={isOpen}
            >
              <span className="font-extrabold text-[var(--color-ink)]">{chapter.name}</span>
              <span className="font-mono text-xs font-bold text-[var(--color-muted)]">
                {tried}/{items.length} attempted{" "}
                <span className={isOpen ? "inline-block rotate-90 ml-1" : "ml-1"}>›</span>
              </span>
            </button>
            {isOpen && (
              <div className="flex flex-col gap-2.5 border-t border-[var(--color-line)] p-4">
                {items.map((item) => (
                  <div key={item.id} className="flex flex-col gap-1">
                    <div className="flex justify-end">
                      <LastTry item={item} />
                    </div>
                    <TryQuestion
                      item={{
                        id: item.id,
                        source_ref: item.source_ref,
                        label: "",
                        marks: item.marks,
                        command_word: item.command_word,
                      }}
                      label={`${seriesName(item.series)} · Paper ${item.paper} · Q${item.question}`}
                      askHref={(q) => tutorHref({ subjectId: id, ask: q })}
                      onAnswered={() => void hub.reload()}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
