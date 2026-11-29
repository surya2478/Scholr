import Link from "next/link";
import type { Stream, SubjectCard } from "@/lib/api";
import { Chip } from "../ui";

// Streams and their subjects come strictly from the API (subject configs); nothing here names a stream or subject.
const STAGE: Record<SubjectCard["stage"], { label: string; tone: "good" | "neutral" | "brand" | "warn" }> = {
  taught: { label: "Full course", tone: "good" },
  lessons: { label: "Notes & Tutor", tone: "brand" },
  planned: { label: "Mapped", tone: "neutral" },
  external: { label: "External", tone: "warn" },
};

const PALETTES = [
  {
    badge: "linear-gradient(135deg,#EC4899,#8B5CF6)",
    bar: "linear-gradient(90deg,#EC4899,#8B5CF6)",
    pillBg: "var(--color-pink-soft)",
    pillFg: "var(--color-pink)",
  },
  {
    badge: "linear-gradient(135deg,#2563EB,#06B6D4)",
    bar: "linear-gradient(90deg,#2563EB,#06B6D4)",
    pillBg: "var(--color-brand-soft)",
    pillFg: "var(--color-brand)",
  },
  {
    badge: "linear-gradient(135deg,#10B981,#0D9488)",
    bar: "linear-gradient(90deg,#10B981,#0D9488)",
    pillBg: "var(--color-good-soft)",
    pillFg: "var(--color-good)",
  },
  {
    badge: "linear-gradient(135deg,#6366F1,#A855F7)",
    bar: "linear-gradient(90deg,#6366F1,#A855F7)",
    pillBg: "var(--color-brand-soft)",
    pillFg: "var(--color-brand)",
  },
];

const EXTERNAL_PALETTE = {
  badge: "linear-gradient(135deg,#F59E0B,#EA580C)",
  bar: "linear-gradient(90deg,#F59E0B,#EA580C)",
  pillBg: "var(--color-warn-soft)",
  pillFg: "var(--color-warn)",
};

export function StageChip({ stage }: { stage: SubjectCard["stage"] }) {
  return <Chip tone={STAGE[stage].tone}>{STAGE[stage].label}</Chip>;
}

/** 2-3 character monogram derived cleanly from the subject's own name (never hard-coded by subject). */
function subjectMonogram(name: string): string {
  const cleaned = name
    .replace(/^(?:Cambridge\s+|CIE\s+|IGCSE\s+|Extended\s+|Core\s+)/gi, "")
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "S";
  if (words[0].length <= 3 && words[0] === words[0].toUpperCase()) return words[0];
  return words[0].slice(0, 2);
}

/** Deterministic palette pick from subject ID + stage (never branches on subject name). */
function pickPalette(subject: SubjectCard, index: number) {
  if (subject.stage === "external") return EXTERNAL_PALETTE;
  let hash = index;
  for (let i = 0; i < subject.id.length; i++) hash = (hash * 31 + subject.id.charCodeAt(i)) >>> 0;
  return PALETTES[hash % PALETTES.length];
}

function SubjectTile({ subject, index }: { subject: SubjectCard; index: number }) {
  const secure = subject.secure ?? 0;
  const isExternal = subject.stage === "external";
  const palette = pickPalette(subject, index);
  const progressCount = secure > 0 ? secure : subject.practised;
  const pct = subject.objectives > 0 ? Math.min(100, Math.round((progressCount / subject.objectives) * 100)) : 0;

  return (
    <Link
      href={`/student/learn/subject/${subject.id}`}
      className="bento group flex flex-col justify-between gap-3.5 p-5 text-left transition hover:-translate-y-0.5 hover:border-[var(--color-brand)]"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span
            className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl text-base font-black text-white shadow-xs"
            style={{ background: palette.badge }}
            aria-hidden="true"
          >
            {subjectMonogram(subject.name)}
          </span>
          <span
            className="rounded-full px-2.5 py-0.5 font-mono text-xs font-bold"
            style={{ background: palette.pillBg, color: palette.pillFg }}
          >
            {subject.syllabus_code ?? STAGE[subject.stage].label}
          </span>
        </div>

        <div>
          <div className="text-[16px] font-extrabold text-[var(--color-ink)] group-hover:text-[var(--color-brand)] transition-colors leading-snug">
            {subject.name}
          </div>
          <div className="mt-0.5 text-[12.5px] font-medium text-[var(--color-muted)]">
            {isExternal
              ? `${subject.objectives} lessons · IGCSE prerequisite bridge`
              : subject.secure === null
                ? `${subject.objectives} syllabus topics`
                : `${subject.objectives} topics · ${subject.practised} started · ${secure} secure`}
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-tile)]">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${pct}%`, background: palette.bar }}
          />
        </div>
        <div className="flex items-center justify-between text-[11.5px] font-semibold text-[var(--color-muted)]">
          <span>{STAGE[subject.stage].label}</span>
          <span className="font-mono font-bold text-[var(--color-ink-2)]">{pct}%</span>
        </div>
      </div>
    </Link>
  );
}

export function StreamSection({ stream }: { stream: Stream }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-[18px] font-extrabold text-[var(--color-ink)]">{stream.name}</h2>
          <p className="text-[13.5px] text-[var(--color-muted)] font-medium">{stream.description}</p>
        </div>
        {stream.status === "later" && <Chip tone="neutral">Scheduled later</Chip>}
      </div>

      {stream.status === "open" && stream.subjects.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stream.subjects.map((subject, idx) => (
            <SubjectTile key={subject.id} subject={subject} index={idx} />
          ))}
        </div>
      )}
    </section>
  );
}

export function MasteryBadge({ level, name }: { level: number | null; name: string | null }) {
  if (level === null || name === null) return <Chip tone="neutral">Not started</Chip>;
  const tone = level >= 3 ? "good" : level >= 2 ? "warn" : "brand";
  return <Chip tone={tone}>{name}</Chip>;
}
