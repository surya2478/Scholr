"use client";

import Link from "next/link";
import { useState } from "react";
import { AddSchoolTestModal } from "@/components/AddSchoolTestModal";
import { useMe } from "@/components/AppShell";
import { ClassCheckIn } from "@/components/ClassCheckIn";
import { DayTimeline } from "@/components/DayTimeline";
import { Icon, type IconName } from "@/components/icons";
import { QuickRecall } from "@/components/learn/QuickRecall";
import { SessionDoors } from "@/components/learn/SessionDoors";
import { StreamSection } from "@/components/learn/Streams";
import { SubjectLevels } from "@/components/SubjectLevels";
import { WeeklyTimedQuestion } from "@/components/WeeklyTimedQuestion";
import { Card, Chip, Empty, ErrorNote } from "@/components/ui";
import type { Commitment, DailyPractice, Plan, ProgressSummary, Stream, TimedQuestion, UpcomingBrief } from "@/lib/api";
import { commitmentDays, greeting, minutes, shortDate } from "@/lib/format";
import { useApi } from "@/lib/useApi";

// Home answers five questions, in this order, and nothing else (PRINCIPLES §UX):
//   What should I do today? · Why does it matter? · How am I progressing? · What am I struggling with? · What next?
// Every number on this page comes from her own record. No points, no levels, no streaks, no badges: the reason to
// come back is that the work is clear and worth doing, not that a counter would break.

/** A time of day, as the planner stores it ("16:30:00"), in the form she reads. */
function clock(value: string | null) {
  return value ? value.slice(0, 5) : "";
}

/**
 * The one thing to do now: a day with no room leads with that, then her plan, then today's set, then the
 * subjects she can open.
 *
 * On a full evening the card does not push work (`primary: false`): her availability on Monday and Thursday is
 * taken entirely by the IIT class, and the family's decision (D-E9, 26 Oct 2026) is that those evenings really
 * are full. The set is still there, offered quietly underneath, because it is her own queue rather than
 * something the day has scheduled.
 */
function nextAction(plan: Plan | null, daily: DailyPractice | null) {
  const left = daily ? daily.total - daily.done : 0;
  if (plan && plan.capacity_minutes === 0) {
    const classes = plan.timeline.filter((b) => b.kind === "commitment");
    return {
      kind: "quiet" as const,
      title: classes.length > 0 ? "Today is full." : "No study time today.",
      detail:
        classes.length > 0
          ? `${classes.map((c) => [c.title, clock(c.start)].filter(Boolean).join(" at ")).join(" · ")}. Scholr has nothing scheduled today — that's the plan, not a gap.`
          : "Nothing is scheduled today. A rest day is a rest day.",
      minutes: 0,
      href: "/student/practice/daily",
      cta: left > 0 ? `If you do want something: today's set, ${left} question${left === 1 ? "" : "s"}` : "",
      primary: false,
    };
  }
  const item = plan?.items.find((i) => i.status === "planned" || i.status === "in_progress");
  if (item) {
    return {
      kind: "plan" as const,
      title: [item.objective_code, item.objective_statement ?? item.subject_name].filter(Boolean).join(" "),
      detail: item.reason,
      subjectId: item.subject_id,
      subject: item.subject_name,
      objectiveId: item.objective_id,
      minutes: item.est_minutes,
      href: item.objective_id
        ? `/student/learn/topic/${item.objective_id}`
        : `/student/practice?subject=${item.subject_id}`,
      cta: "Start this lesson",
      primary: true,
    };
  }
  if (left > 0) {
    return {
      kind: "set" as const,
      title: `Today's set — ${left} question${left === 1 ? "" : "s"} left`,
      detail: "Chosen from your plan, your mistakes and what's due for revision.",
      minutes: daily?.doors.find((d) => d.key === "today")?.minutes ?? 0,
      href: "/student/practice/daily",
      cta: "Open today's set",
      primary: true,
    };
  }
  if (daily && daily.total > 0) {
    return {
      kind: "done" as const,
      title: "That's today's work done.",
      detail:
        daily.tomorrow.length > 0
          ? `Tomorrow starts with ${daily.tomorrow[0].objective_code} ${daily.tomorrow[0].objective_statement}.`
          : "Nothing is waiting for tomorrow yet.",
      minutes: 0,
      href: "/student/practice/daily",
      cta: "See what you did",
      primary: true,
    };
  }
  return {
    kind: "open" as const,
    title: "Pick up where you like",
    detail: "Open a subject and choose a topic — your lessons and questions are all there.",
    minutes: 0,
    href: "/student/learn",
    cta: "Open my subjects",
  };
}

/** "Sunday, 29 Nov" from the plan date. */
function longDate(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-GB", { weekday: "long" })}, ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
}

/** Whole days from today to a due date: "today", "tomorrow", "in 4 days". */
function inDays(iso: string): string {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const due = new Date(iso);
  due.setHours(0, 0, 0, 0);
  const n = Math.round((due.getTime() - start.getTime()) / 86_400_000);
  return n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
}

/** "IGCSE Sociology" + "0495" -> "SOCIOLOGY 0495" for the hero chip. */
function subjectChip(name: string, code: string | undefined): string {
  const number = code?.match(/\d{4}/)?.[0];
  return `${name.replace(/^IGCSE\s+/i, "")}${number ? ` ${number}` : ""}`.toUpperCase();
}

function WeekFact({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-lg font-fun font-bold text-ink">{value}</span>
      <span className="text-[11px] font-medium text-muted">{label}</span>
    </div>
  );
}

function QuickLink({ href, label, icon }: { href: string; label: string; icon: IconName }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] px-3 py-2 text-xs font-bold text-[var(--color-ink-2)] transition hover:border-[var(--color-brand)] hover:text-[var(--color-brand)]"
    >
      <Icon name={icon} className="h-4 w-4" />
      {label}
    </Link>
  );
}

export default function StudentHome() {
  const me = useMe();
  const plan = useApi<Plan>("/plan/today");
  const progress = useApi<ProgressSummary>("/progress/summary");
  const upcoming = useApi<UpcomingBrief[]>("/upcoming-assessments?upcoming_only=true");
  const streams = useApi<Stream[]>("/learn/streams");
  const daily = useApi<DailyPractice>("/practice/daily");
  const commitments = useApi<Commitment[]>("/commitments");
  const timed = useApi<TimedQuestion[]>("/timed-questions");
  const [addTestOpen, setAddTestOpen] = useState(false);

  const first = me?.student?.display_name.split(" ")[0] ?? "";
  const week = progress.data?.week;
  const subjects = progress.data?.subjects ?? [];
  const focus = progress.data?.focus ?? [];
  const wins = progress.data?.recent_wins ?? [];
  const next = nextAction(plan.data ?? null, daily.data ?? null);
  const soon = (upcoming.data ?? []).slice(0, 2);
  const nextSubjectId = "subjectId" in next ? next.subjectId : null;
  const nextSubject = "subject" in next ? next.subject : null;
  const nextCode = (streams.data ?? [])
    .flatMap((st) => st.subjects)
    .find((sub) => sub.id === nextSubjectId)?.syllabus_code ?? undefined;
  // "Boosted for Thursday's test": only when a real school test in the same subject is coming up.
  const boostedBy = nextSubjectId ? (upcoming.data ?? []).find((u) => u.subject_id === nextSubjectId) : undefined;
  const recallObjective =
    ("objectiveId" in next ? next.objectiveId : null) ??
    daily.data?.doors.find((d) => d.key === "deep")?.objective_id ??
    null;
  const solvedShare =
    week && week.attempts_evaluated > 0 ? Math.round((100 * week.answers_without_help) / week.attempts_evaluated) : null;

  return (
    <div className="space-y-7">
      {/* ---- Who, and what today is ------------------------------------------------------------------ */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] md:text-[34px] font-black tracking-tight leading-tight text-[var(--color-ink)]">
            {greeting()}
            {first ? `, ${first}` : ""}.
          </h1>
          <p className="mt-1 text-[15px] font-medium text-[var(--color-muted)]">
            {plan.data ? longDate(plan.data.plan_date) : "Today"}
            {plan.data && plan.data.planned_minutes > 0 ? ` · ${minutes(plan.data.planned_minutes)} planned` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {soon.length > 0 && (
            <Link
              href="/student/tests"
              className="chip"
              style={{ background: "var(--color-warn-soft)", color: "var(--color-warn)", padding: "8px 12px" }}
            >
              <span aria-hidden="true">📅</span>
              <span>
                {soon[0].title} · {inDays(soon[0].due_at)}
                {soon.length > 1 ? ` +${soon.length - 1}` : ""}
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setAddTestOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] border border-[var(--color-line)] bg-[var(--color-tile)] px-4 text-[14px] font-bold text-[var(--color-brand)] hover:opacity-90 transition cursor-pointer"
          >
            <span>+ Add school test</span>
          </button>
        </div>
      </header>
      <AddSchoolTestModal
        open={addTestOpen}
        onClose={() => setAddTestOpen(false)}
        onCreated={() => {
          void upcoming.reload(); // today's plan was built this morning; the test's topics lift from the next one
        }}
      />

      {/* ---- 1. What should I do today, and why does it matter? --------------------------------------- */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <section
        className={`lg:col-span-8 rounded-[26px] p-6 md:p-7 flex flex-col justify-between gap-5 ${
          next.primary ? "text-white shadow-lg" : "bento"
        }`}
        style={
          next.primary
            ? { background: "linear-gradient(135deg, #4338CA 0%, #5B4BFF 55%, #7C3AED 100%)" }
            : undefined
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="chip"
            style={
              next.primary
                ? { background: "rgba(255,255,255,0.16)", color: "#fff", borderColor: "rgba(255,255,255,0.25)" }
                : { background: "var(--color-brand-soft)", color: "var(--color-brand)", borderColor: "transparent" }
            }
          >
            {next.kind === "plan" || next.kind === "set" ? "DO THIS NEXT" : "TODAY"}
            {nextSubject ? ` · ${subjectChip(nextSubject, nextCode)}` : ""}
            {next.minutes > 0 ? ` · ~${next.minutes} MIN` : ""}
          </span>
          {next.primary && boostedBy && (
            <span className="text-[13px] font-semibold text-indigo-100">
              Boosted for {new Date(boostedBy.due_at).toLocaleDateString("en-GB", { weekday: "long" })}&apos;s test
            </span>
          )}
        </div>

        <div className="space-y-2">
          <h2
            className={`text-[26px] md:text-[32px] font-black tracking-tight leading-tight ${
              next.primary ? "text-white" : "text-[var(--color-ink)]"
            }`}
          >
            {next.title}
          </h2>
          <p
            className={`text-[16px] leading-relaxed max-w-2xl ${
              next.primary ? "text-indigo-100" : "text-[var(--color-ink-2)]"
            }`}
          >
            {next.detail}
          </p>
        </div>

        {plan.error ? <ErrorNote error={plan.error} /> : null}

        <div className="flex flex-wrap items-center gap-3">
          {next.primary ? (
            <Link
              href={next.href}
              className="inline-flex min-h-[50px] items-center gap-2 rounded-[14px] bg-white px-5 text-[15.5px] font-bold text-[#3730A3] shadow-sm transition hover:opacity-95"
            >
              <span>{next.cta} →</span>
            </Link>
          ) : next.cta ? (
            <Link
              href={next.href}
              className="inline-flex items-center gap-1.5 text-[15px] font-bold text-[var(--color-brand)] hover:underline"
            >
              <span>{next.cta}</span>
              <Icon name="arrow" className="h-4 w-4" />
            </Link>
          ) : null}
          <Link
            href="/student/homework"
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-[14px] px-4 text-[14.5px] font-bold transition ${
              next.primary
                ? "border border-white/30 bg-white/15 text-white hover:bg-white/20"
                : "border border-[var(--color-line)] bg-[var(--color-tile)] text-[var(--color-ink)] hover:opacity-90"
            }`}
          >
            <span aria-hidden="true">📸</span>
            <span>Photograph my homework</span>
          </Link>
          <Link
            href="/student/tutor"
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-[14px] px-4 text-[14.5px] font-bold transition ${
              next.primary
                ? "border border-white/30 bg-white/15 text-white hover:bg-white/20"
                : "border border-[var(--color-line)] bg-[var(--color-tile)] text-[var(--color-ink)] hover:opacity-90"
            }`}
          >
            <span aria-hidden="true">🤖</span>
            <span>Ask the Tutor</span>
          </Link>
        </div>
      </section>
      <div className="lg:col-span-4">
        <QuickRecall objectiveId={recallObjective} />
      </div>
      </div>

      {/* ---- How much time have you got? (the three doors, F2) ---------------------------------------- */}
      <SessionDoors doors={daily.data?.doors ?? []} />

      {/* ---- 2. What am I struggling with? · How was my week? ----------------------------------------- */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="bento lg:col-span-7 space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[17px] font-extrabold text-[var(--color-ink)]">Worth your attention</h3>
            <Link href="/student/mistakes" className="text-[14px] font-bold text-[var(--color-brand)] hover:underline">
              All mistakes →
            </Link>
          </div>
          {progress.error ? <ErrorNote error={progress.error} /> : null}
          {progress.data && focus.length === 0 && (
            <Empty>Nothing is nagging right now — no open mistakes, nothing overdue for revision.</Empty>
          )}
          <ul className="space-y-2">
            {focus.slice(0, 5).map((f, i) => (
              <li key={i}>
                <Link
                  href={f.objective_id ? `/student/learn/topic/${f.objective_id}` : "/student/mistakes"}
                  className="soft-box flex items-center justify-between gap-3 rounded-xl p-3 text-[14px] transition hover:border-[var(--color-brand)]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Chip tone={f.kind === "mistake" ? "warn" : "brand"}>{f.kind === "mistake" ? "Mistake" : "Revision"}</Chip>
                    <span className="min-w-0 text-[var(--color-ink)]">
                      {f.objective_code ? <b className="font-bold">{f.objective_code} </b> : null}
                      {f.label}
                    </span>
                  </span>
                  <span className="flex-none font-bold text-[var(--color-brand)]">{f.kind === "mistake" ? "Fix →" : "Review →"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="bento lg:col-span-5 space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[17px] font-extrabold text-[var(--color-ink)]">This Week</h3>
            <Link href="/student/progress" className="text-[14px] font-bold text-[var(--color-brand)] hover:underline">
              Full analytics →
            </Link>
          </div>
          {week ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="soft-box rounded-xl p-3.5">
                  <div className="font-mono text-[26px] font-black" style={{ color: "var(--color-good)" }}>
                    {week.attempts_evaluated}
                  </div>
                  <div className="text-[13px] text-[var(--color-muted)]">Marked answers</div>
                </div>
                <div className="soft-box rounded-xl p-3.5">
                  <div className="font-mono text-[26px] font-black text-[var(--color-brand)]">
                    {solvedShare === null ? "—" : `${solvedShare}%`}
                  </div>
                  <div className="text-[13px] text-[var(--color-muted)]">Solved unaided</div>
                </div>
              </div>
              <p className="text-[12.5px] text-[var(--color-muted)]">
                {week.active_days} of 7 days studied · {minutes(week.study_minutes)} answering · {week.mistakes_fixed} mistake
                {week.mistakes_fixed === 1 ? "" : "s"} cleared. A rest day is a rest day.
              </p>
            </>
          ) : (
            <Empty>Your week will fill in as you work.</Empty>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* ---- What did class cover today? (F4, improvement 7) -------------------------------------- */}
          <ClassCheckIn />

          {/* ---- This week's timed question (improvement 4) ------------------------------------------ */}
          <WeeklyTimedQuestion questions={timed.data ?? []} />

          {/* ---- 3. What's the shape of my day? ------------------------------------------------------ */}
          <Card title="Today's plan" subtitle={plan.data ? shortDate(plan.data.plan_date) : undefined}>
            {plan.data?.notices.map((n) => (
              <p key={n} className="rounded-xl border border-brand-soft bg-brand-soft px-4 py-2.5 text-xs font-medium text-ink-2">
                {n}
              </p>
            ))}
            {plan.data ? <DayTimeline plan={plan.data} onChange={plan.setData} /> : null}
            {commitments.data && commitments.data.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-faint">This week</span>
                {commitments.data.map((c) => (
                  <span key={c.id} className="rounded-lg border border-line-soft bg-tile px-2.5 py-1 text-[11px] font-medium text-ink-2">
                    {[commitmentDays(c.rrule), c.title, c.start_time].filter(Boolean).join(" · ")}
                  </span>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* ---- 5. How am I progressing? -------------------------------------------------------------- */}
        <aside className="flex flex-col gap-6">
          <Card title="Topics secure" subtitle="Counted from questions you have answered — never from reading alone.">
            {subjects.length === 0 && <Empty>Your subjects will appear here.</Empty>}
            <div className="flex flex-col gap-4">
              {subjects.map((s) => (
                <SubjectLevels key={s.subject_id} subject={s} />
              ))}
            </div>
          </Card>

          {wins.length > 0 && (
            <Card title="Recently secure" subtitle="Topics you have proved, not just read.">
              <ul className="flex flex-col gap-1.5">
                {wins.slice(0, 4).map((w) => (
                  <li key={w.objective_code} className="text-xs font-medium text-ink-2">
                    <b className="font-bold text-ink">{w.objective_code}</b> {w.objective_statement}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div className="flex flex-wrap gap-2">
            <QuickLink href="/student/practice" label="Question bank" icon="practice" />
            <QuickLink href="/student/papers" label="Past papers" icon="clock" />
            <QuickLink href="/student/mistakes" label="My mistakes" icon="mistakes" />
            <QuickLink href="/student/progress" label="Progress" icon="progress" />
            <QuickLink href="/student/iit" label="IIT classes" icon="external" />
          </div>
        </aside>
      </div>

      {/* ---- 4. What next? Everything she can open ------------------------------------------------- */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-fun font-bold text-ink">Your subjects</h2>
            <p className="text-xs font-medium text-muted">Every topic, with its lesson and its questions.</p>
          </div>
          <Link href="/student/learn" className="text-xs font-bold text-brand hover:underline">
            See all topics →
          </Link>
        </div>
        {streams.error ? <ErrorNote error={streams.error} /> : null}
        {(streams.data ?? []).map((stream) => (
          <StreamSection key={stream.key} stream={stream} />
        ))}
      </section>
    </div>
  );
}
