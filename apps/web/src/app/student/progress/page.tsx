"use client";

import Link from "next/link";
import { CalibrationMatrix } from "@/components/CalibrationMatrix";
import { ExamPicture } from "@/components/ExamPicture";
import { IndependenceMeter } from "@/components/IndependenceMeter";
import { SubjectLevels } from "@/components/SubjectLevels";
import { Card, Chip, Empty, ErrorNote, LevelBar, Stat } from "@/components/ui";
import type { Mastery, Metacognition, ProgressSummary } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export default function Progress() {
  const summary = useApi<ProgressSummary>("/progress/summary");
  const metacognition = useApi<Metacognition>("/progress/metacognition");
  const mastery = useApi<Mastery[]>("/mastery");
  const skills = useApi<{ subject_id: string; skill_code: string; skill_name: string; score: number; evidence_count: number }[]>(
    "/skills",
  );
  const week = summary.data?.week;
  const unaidedPct =
    week && week.attempts_evaluated > 0
      ? `${Math.round((100 * week.answers_without_help) / week.attempts_evaluated)}%`
      : "—";

  return (
    <div className="space-y-6">
      {/* Kinetic Studio Progress Header (Mockup §7) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-[var(--color-ink)]">
            My Progress &amp; Exam Skills
          </h1>
          <p className="mt-0.5 text-xs md:text-sm text-[var(--color-muted)] font-medium">
            Every mastery level, calibration score, and Assessment Objective comes strictly from your marked answers.
          </p>
        </div>
        <Link
          href="/student/mistakes"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition hover:opacity-90"
          style={{ background: "var(--color-alert-soft)", color: "var(--color-alert)" }}
        >
          <span>🛠️</span>
          <span>Open Mistakes Log →</span>
        </Link>
      </div>

      {/* 4-Column Kinetic Stat Cards (Mockup §7) */}
      {summary.error ? <ErrorNote error={summary.error} /> : null}
      {week && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bento p-4">
            <div className="text-xs font-semibold text-[var(--color-muted)]">Answers marked</div>
            <div className="font-mono text-2xl font-black text-[var(--color-ink)] mt-1">{week.attempts_evaluated}</div>
          </div>
          <div className="bento p-4">
            <div className="text-xs font-semibold text-[var(--color-muted)]">Solved unaided</div>
            <div className="font-mono text-2xl font-black mt-1" style={{ color: "var(--color-good)" }}>{unaidedPct}</div>
          </div>
          <div className="bento p-4">
            <div className="text-xs font-semibold text-[var(--color-muted)]">Active days</div>
            <div className="font-mono text-2xl font-black text-[var(--color-ink)] mt-1">{week.active_days} / 7</div>
          </div>
          <div className="bento p-4">
            <div className="text-xs font-semibold text-[var(--color-muted)]">Plan items done</div>
            <div className="font-mono text-2xl font-black mt-1" style={{ color: "var(--color-warn)" }}>
              {week.plan_items_completed} / {week.plan_items_total}
            </div>
          </div>
        </div>
      )}

      {/* One honest exam picture per subject (improvement 10) */}
      <ExamPicture />

      {/* Metacognitive Calibration Matrix (Confidence vs Performance) */}
      <CalibrationMatrix data={metacognition.data} />

      {/* Socratic Independence Index (Anti-Dependency) */}
      <IndependenceMeter data={metacognition.data?.independence} />

      {/* Topics by Level */}
      <Card title="Topics by mastery level" subtitle="Based on your checked answers and marked papers">
        <div className="space-y-3">
          {summary.data?.subjects.map((s) => (
            <SubjectLevels key={s.subject_id} subject={s} />
          ))}
        </div>
      </Card>

      {/* Exam Skills / Cambridge Assessment Objectives */}
      <Card
        title="Cambridge Assessment Objectives (AO Breakdown)"
        subtitle="How your marks split across official Assessment Objectives (from checked exam questions)"
      >
        {skills.data?.length === 0 && (
          <Empty>Skill scores appear once written answers have verified marks.</Empty>
        )}
        <ul className="flex flex-col gap-3">
          {skills.data?.map((sk, idx) => {
            const pct = Math.round(sk.score * 100);
            const barColors = ["#10B981", "#5B4BFF", "#F59E0B", "#EC4899"];
            const color = barColors[idx % barColors.length];
            return (
              <li key={`${sk.subject_id}${sk.skill_code}`} className="space-y-1.5 text-xs font-bold">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--color-ink)]">
                    <span className="font-mono mr-1.5" style={{ color }}>{sk.skill_code}</span>
                    {sk.skill_name}
                  </span>
                  <span className="font-mono text-[var(--color-ink-2)]">
                    {pct}% ({sk.evidence_count})
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-tile)]">
                  <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: color }} />
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {/* Topics with Evidence */}
      <Card title="Topics with Evidence" subtitle="Detailed mastery ranking by objective">
        {mastery.error ? <ErrorNote error={mastery.error} /> : null}
        {mastery.data?.length === 0 && (
          <Empty>Answer some practice questions in the Maths Lab or Sociology Club to start building your topic levels.</Empty>
        )}
        <ul className="flex flex-col divide-y divide-slate-100">
          {mastery.data
            ?.slice()
            .sort((a, b) => a.objective_code.localeCompare(b.objective_code, undefined, { numeric: true }))
            .map((m) => (
              <li key={m.objective_id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="w-14 text-xs font-fun font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200/80 text-center flex-none">
                  {m.objective_code}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">
                  {m.objective_statement}
                </span>
                {m.retention_risk === "high" && <Chip tone="warn">Review due ⏰</Chip>}
                <LevelBar level={m.level} />
                <span className="w-24 text-right text-xs font-fun font-bold text-slate-700 flex-none">
                  {m.level_name}
                </span>
              </li>
            ))}
        </ul>
      </Card>
    </div>
  );
}
