"use client";

import Link from "next/link";
import type { SessionDoor } from "@/lib/api";

// Three ways into today's work (docs/GO-LIVE-ENGAGEMENT.md F2), drawn as the Kinetic Studio mockup's three tiles.
// Every figure is the API's own, computed from the door's real content; a closed door stays visible with its reason.
const DOORS: Record<
  SessionDoor["key"],
  { title: (door: SessionDoor) => string; emoji: string; bg: string; fg: string; href: (door: SessionDoor) => string }
> = {
  quick: {
    title: (door) => (door.minutes > 0 ? `${door.minutes}-Min Memory Boost` : "Memory Boost"),
    emoji: "⚡",
    bg: "var(--color-good-soft)",
    fg: "var(--color-good)",
    href: () => "/student/practice/memory-boost",
  },
  today: {
    title: () => "Today's Set",
    emoji: "🎯",
    bg: "var(--color-brand-soft)",
    fg: "var(--color-brand)",
    href: () => "/student/practice/daily",
  },
  deep: {
    title: () => "One Topic, Properly",
    emoji: "🏆",
    bg: "var(--color-warn-soft)",
    fg: "var(--color-warn)",
    href: (door) => (door.objective_id ? `/student/learn/topic/${door.objective_id}` : "/student/learn"),
  },
};

function Door({ door }: { door: SessionDoor }) {
  const meta = DOORS[door.key];
  const chip = door.key === "quick" && door.questions > 0 ? `${door.questions} Qs` : `${door.minutes} min`;
  const line =
    !door.open
      ? door.closed_reason
      : door.key === "deep" && door.objective_code
        ? `${door.objective_code} ${door.objective_statement ?? ""}`
        : door.text;
  const body = (
    <div className="flex items-center gap-3.5">
      <div
        className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl text-2xl"
        style={{ background: meta.bg }}
        aria-hidden="true"
      >
        {meta.emoji}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-extrabold text-[var(--color-ink)]">{meta.title(door)}</span>
          {door.open && (
            <span
              className="rounded-full px-2 py-0.5 font-mono text-[12px] font-bold"
              style={{ background: meta.bg, color: meta.fg }}
            >
              {chip}
            </span>
          )}
        </div>
        <p className="mt-0.5 line-clamp-2 text-[13.5px] text-[var(--color-muted)]">{line}</p>
      </div>
    </div>
  );

  if (!door.open) {
    return <div className="soft-box h-full rounded-[22px] p-4 opacity-80">{body}</div>;
  }
  return (
    <Link href={meta.href(door)} className="bento h-full p-4 text-left transition hover:-translate-y-0.5">
      {body}
    </Link>
  );
}

export function SessionDoors({ doors }: { doors: SessionDoor[] }) {
  if (doors.length === 0) return null;
  return (
    <section aria-label="Pick a door" className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-3">
      {doors.map((door) => (
        <Door key={door.key} door={door} />
      ))}
    </section>
  );
}
