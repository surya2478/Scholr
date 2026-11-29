"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { MasteryBadge, StageChip } from "@/components/learn/Streams";
import { Chip, Empty, ErrorNote } from "@/components/ui";
import type { Chapter, ObjectiveCard, SubjectLearn } from "@/lib/api";
import { useApi } from "@/lib/useApi";

type FilterMode = "all" | "practised" | "secure" | "has_questions" | "struggled";

function collectObjectives(chapter: Chapter): ObjectiveCard[] {
  return [
    ...chapter.objectives,
    ...chapter.chapters.flatMap((c) => collectObjectives(c)),
  ];
}

function matchesObjective(
  o: ObjectiveCard,
  query: string,
  filter: FilterMode,
  external: boolean
): boolean {
  if (query) {
    const q = query.toLowerCase();
    const hit =
      o.code.toLowerCase().includes(q) || o.statement.toLowerCase().includes(q);
    if (!hit) return false;
  }
  if (filter === "practised") {
    return external ? o.classes > 0 : (o.mastery_level ?? 0) >= 1;
  }
  if (filter === "secure") {
    return (o.mastery_level ?? 0) >= 3;
  }
  if (filter === "has_questions") {
    return o.items > 0;
  }
  if (filter === "struggled") {
    return external ? o.struggled : (o.mastery_level ?? 0) === 1 || (o.mastery_level ?? 0) === 2;
  }
  return true;
}

function filterChapter(
  chapter: Chapter,
  query: string,
  filter: FilterMode,
  external: boolean
): Chapter | null {
  const q = query.trim().toLowerCase();
  const chapterNameMatches = q.length > 0 && chapter.name.toLowerCase().includes(q);
  const effectiveQuery = chapterNameMatches ? "" : q;

  const objectives = chapter.objectives.filter((o) =>
    matchesObjective(o, effectiveQuery, filter, external)
  );
  const children = chapter.chapters
    .map((c) => filterChapter(c, effectiveQuery, filter, external))
    .filter((c): c is Chapter => c !== null);

  if (objectives.length === 0 && children.length === 0) {
    return null;
  }
  return { ...chapter, objectives, chapters: children };
}

function ClassChip({ objective }: { objective: ObjectiveCard }) {
  if (objective.classes === 0)
    return <span className="font-mono text-[11px] font-semibold text-slate-400">NO LOGS</span>;
  return (
    <Chip tone={objective.struggled ? "warn" : "neutral"}>
      {objective.classes} class{objective.classes === 1 ? "" : "es"}
      {objective.struggled ? " · flagged" : ""}
    </Chip>
  );
}

function TopicRow({ objective, external }: { objective: ObjectiveCard; external: boolean }) {
  return (
    <div className="group flex flex-wrap items-center justify-between gap-3 py-3 px-2 rounded-xl transition hover:bg-[var(--color-tile)]/60">
      <Link
        href={`/student/learn/topic/${objective.id}`}
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        <span
          className="min-w-[3.25rem] flex-none rounded-lg px-2 py-0.5 text-center font-mono text-xs font-bold transition-colors"
          style={{ background: "var(--color-brand-soft)", color: "var(--color-brand)" }}
        >
          {objective.code}
        </span>
        <span className="min-w-0 flex-1 text-sm font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brand)] transition-colors">
          {objective.statement}
        </span>
      </Link>

      <div className="flex flex-wrap items-center gap-2">
        {!external && objective.lesson === "ready" && (
          <Link
            href={`/student/learn/topic/${objective.id}#notes`}
            className="rounded-lg px-2.5 py-1 text-[11.5px] font-bold transition hover:opacity-85"
            style={{ background: "var(--color-brand-soft)", color: "var(--color-brand)" }}
          >
            📖 Notes
          </Link>
        )}
        {!external && (objective.items > 0 || objective.lesson === "ready") && (
          <Link
            href={`/student/learn/topic/${objective.id}#easy-1`}
            className="rounded-lg px-2.5 py-1 text-[11.5px] font-bold transition hover:opacity-85"
            style={{ background: "var(--color-good-soft)", color: "var(--color-good)" }}
          >
            ✍️ Topic Qs{objective.items > 0 ? ` (${objective.items})` : ""}
          </Link>
        )}
        {external ? (
          <ClassChip objective={objective} />
        ) : objective.school_led ? (
          <Chip tone="neutral">School-led</Chip>
        ) : (
          <MasteryBadge level={objective.mastery_level} name={objective.mastery_name} />
        )}
      </div>
    </div>
  );
}

function ChapterBlock({
  chapter,
  depth,
  external,
  forceOpen,
}: {
  chapter: Chapter;
  depth: number;
  external: boolean;
  forceOpen: boolean;
}) {
  const [manualOpen, setManualOpen] = useState<boolean | null>(null);
  const open = manualOpen !== null ? manualOpen : forceOpen;

  const allObjectives = useMemo(() => collectObjectives(chapter), [chapter]);
  const total = allObjectives.length;
  if (total === 0) return null;

  const practisedCount = allObjectives.filter((o) =>
    external ? o.classes > 0 : (o.mastery_level ?? 0) >= 1
  ).length;
  const secureCount = allObjectives.filter((o) => (o.mastery_level ?? 0) >= 3).length;
  const totalQuestions = allObjectives.reduce((acc, o) => acc + o.items, 0);
  const pct = Math.round(((external ? practisedCount : secureCount || practisedCount) / total) * 100);

  if (depth === 0 && chapter.chapters.length > 0) {
    return (
      <div className="flex flex-col gap-2.5 pt-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500">
            {chapter.name}
          </h2>
          <span className="font-mono text-[11px] font-semibold text-slate-400">
            {total} topics
          </span>
        </div>
        {chapter.objectives.map((o) => (
          <TopicRow key={o.id} objective={o} external={external} />
        ))}
        {chapter.chapters.map((c) => (
          <ChapterBlock
            key={c.id}
            chapter={c}
            depth={depth + 1}
            external={external}
            forceOpen={forceOpen}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="bento overflow-hidden transition hover:border-[var(--color-brand)]">
      <button
        type="button"
        onClick={() => setManualOpen(!open)}
        className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer"
        aria-expanded={open}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="text-[15px] font-extrabold text-[var(--color-ink)]">{chapter.name}</span>
          {practisedCount > 0 && (
            <span
              className="rounded-lg px-2 py-0.5 font-mono text-xs font-bold"
              style={{ background: "var(--color-good-soft)", color: "var(--color-good)" }}
            >
              {external
                ? `${practisedCount} / ${total} logged`
                : secureCount > 0
                ? `${secureCount} / ${total} secure`
                : `${practisedCount} / ${total} started`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold text-[var(--color-muted)]">
          {!external && totalQuestions > 0 && (
            <span className="hidden sm:inline font-mono text-[11.5px]">
              {totalQuestions} past-paper Qs
            </span>
          )}
          {practisedCount > 0 && (
            <div className="hidden sm:block h-2 w-20 overflow-hidden rounded-full bg-[var(--color-tile)]">
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, background: "linear-gradient(90deg,#5B4BFF,#10B981)" }}
              />
            </div>
          )}
          <span className="font-mono text-xs font-bold">
            {total} topic{total === 1 ? "" : "s"}
          </span>
          <span className={`inline-block transition-transform ${open ? "rotate-90" : ""}`}>
            ›
          </span>
        </div>
      </button>
      {open && (
        <div className="flex flex-col divide-y divide-[var(--color-line-soft)] border-t border-[var(--color-line)] px-3 py-1.5">
          {chapter.objectives.map((o) => (
            <TopicRow key={o.id} objective={o} external={external} />
          ))}
          {chapter.chapters.map((c) => (
            <ChapterBlock
              key={c.id}
              chapter={c}
              depth={depth + 1}
              external={external}
              forceOpen={forceOpen}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function SubjectPage() {
  const { id } = useParams<{ id: string }>();
  const view = useApi<SubjectLearn>(`/learn/subjects/${id}`);
  const subject = view.data?.subject;
  const external = subject?.stage === "external";

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [expandAll, setExpandAll] = useState(false);

  const filteredChapters = useMemo(() => {
    const raw = view.data?.chapters ?? [];
    if (!search.trim() && filter === "all") return raw;
    return raw
      .map((c) => filterChapter(c, search, filter, Boolean(external)))
      .filter((c): c is Chapter => c !== null);
  }, [view.data?.chapters, search, filter, external]);

  const forceOpen = expandAll || search.trim().length > 0 || filter !== "all";

  return (
    <div className="space-y-5">
      <Link href="/student/learn" className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-[var(--color-brand)] hover:underline">
        ← All subjects
      </Link>
      {view.error ? <ErrorNote error={view.error} /> : null}
      {subject && (
        <section className="bento p-6 md:p-7 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StageChip stage={subject.stage} />
                {subject.syllabus_code && (
                  <Chip tone="brand">Syllabus {subject.syllabus_code}</Chip>
                )}
              </div>
              <h1 className="text-[26px] md:text-[32px] font-extrabold tracking-tight text-[var(--color-ink)] leading-tight">
                {subject.name}
              </h1>
              <p className="text-[14.5px] text-[var(--color-muted)] font-medium">
                {subject.secure === null
                  ? `${subject.objectives} syllabus topics ready · revision notes and topic questions`
                  : `${subject.secure} of ${subject.objectives} topics secure · ${subject.practised} topics started`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {subject.stage === "taught" && (
                <Link
                  href={`/student/learn/subject/${subject.id}/past-papers`}
                  className="btn-tactile inline-flex items-center gap-1.5 px-4 min-h-[44px] text-[13.5px] font-extrabold"
                >
                  Past-paper questions →
                </Link>
              )}
              {(view.data?.non_calculator_questions ?? 0) > 0 && (
                <Link
                  href={`/student/practice?subject=${subject.id}&no_calculator=1`}
                  title={`${view.data?.non_calculator_questions} questions from Paper 2, which allows no calculator`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-warn)]/40 bg-[var(--color-warn-soft)] px-4 min-h-[44px] text-[13.5px] font-extrabold text-[var(--color-warn)] hover:opacity-90 transition"
                >
                  Practise without calculator →
                </Link>
              )}
              <button
                type="button"
                onClick={() => setExpandAll((v) => !v)}
                className="rounded-xl border border-[var(--color-line)] bg-[var(--color-tile)] hover:border-[var(--color-brand)] px-3.5 min-h-[44px] text-[13px] font-bold text-[var(--color-ink-2)] cursor-pointer transition"
              >
                {expandAll ? "Collapse chapters" : "Expand all chapters"}
              </button>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-4 border-t border-[var(--color-line-soft)]">
            <div className="relative flex-1">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search topic name or syllabus code (e.g. '1.1', 'quadratic', 'forces')…"
                className="h-11 w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-tile)] pl-3.5 pr-8 text-[14px] font-medium text-[var(--color-ink)] placeholder:text-[var(--color-muted)] outline-none focus:border-[var(--color-brand)] focus:bg-[var(--color-surface)]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[13px] text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                external
                  ? [
                      { key: "all", label: "All lessons" },
                      { key: "practised", label: "Logged classes" },
                      { key: "struggled", label: "Flagged hard" },
                    ]
                  : [
                      { key: "all", label: "All topics" },
                      { key: "practised", label: "Started" },
                      { key: "secure", label: "Secure" },
                      ...(subject.stage === "taught"
                        ? [{ key: "has_questions", label: "Has exam Qs" }]
                        : []),
                    ]
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key as FilterMode)}
                  className={`topic-part cursor-pointer ${filter === item.key ? "active" : ""}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="flex flex-col gap-3">
        {filteredChapters.length === 0 && !view.loading && (
          <Empty>
            No topics matched your search or filter.{" "}
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setFilter("all");
              }}
              className="font-bold text-blue-600 underline ml-1 cursor-pointer"
            >
              Reset filters
            </button>
          </Empty>
        )}
        {filteredChapters.map((chapter) => (
          <ChapterBlock
            key={chapter.id}
            chapter={chapter}
            depth={0}
            external={Boolean(external)}
            forceOpen={forceOpen}
          />
        ))}
      </div>
    </div>
  );
}
