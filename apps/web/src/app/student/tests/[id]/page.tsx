"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AnswerBox } from "@/components/AnswerBox";
import { EvaluationCard } from "@/components/EvaluationCard";
import { ExamClock, SittingClock } from "@/components/SittingClock";
import { Button, Card, Chip, ErrorNote } from "@/components/ui";
import { api, type Assessment, type Evaluation } from "@/lib/api";
import { KIND_LABELS } from "@/lib/format";
import { useApi } from "@/lib/useApi";

export default function TestDetail() {
  const { id } = useParams<{ id: string }>();
  const test = useApi<Assessment>(`/assessments/${id}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [marking, setMarking] = useState<string | null>(null);
  // Flags are a note to herself for this sitting: kept in this browser so a reload does not lose them, never stored
  // as a record. Storage can be blocked (private window), so every read and write is allowed to fail.
  const flagKey = `scholr.flags.${id}`;
  const [flagged, setFlagged] = useState<Set<number>>(() => {
    try {
      const raw = typeof window === "undefined" ? null : window.sessionStorage.getItem(flagKey);
      return new Set<number>(raw ? (JSON.parse(raw) as number[]) : []);
    } catch {
      return new Set<number>();
    }
  });

  function toggleFlag(pos: number) {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(pos)) next.delete(pos);
      else next.add(pos);
      try {
        window.sessionStorage.setItem(flagKey, JSON.stringify([...next]));
      } catch {
        // the flag still works for this page view
      }
      return next;
    });
  }

  async function act(path: "start" | "submit") {
    if (path === "submit") {
      const items = test.data?.items ?? [];
      const answeredCount = items.filter((i) => Boolean(i.attempt_id)).length;
      const unansweredCount = items.length - answeredCount;
      const msg = `Submit this test? You cannot change answers afterwards.\n\nAnswered: ${answeredCount} · Flagged for review: ${flagged.size} · Unanswered: ${unansweredCount}`;
      if (!window.confirm(msg)) return;
    }
    setBusy(true);
    setError(null);
    try {
      test.setData(await api<Assessment>(`/assessments/${id}/${path}`, { method: "POST" }));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function markAll() {
    const unmarked = test.data?.items.filter((i) => i.attempt_id && !i.evaluation_status) ?? [];
    setError(null);
    for (const item of unmarked) {
      setMarking(`Marking question ${item.position + 1}…`);
      try {
        await api<Evaluation>(`/attempts/${item.attempt_id}/evaluate`, { method: "POST" });
      } catch (err) {
        setError(err);
        break;
      }
    }
    setMarking(null);
    await test.reload();
  }

  const a = test.data;
  if (test.error) return <ErrorNote error={test.error} />;
  if (!a) return <p className="text-sm text-muted">Loading…</p>;
  const inProgress = a.status === "in_progress";
  const submitted = a.status === "submitted" || a.status === "evaluated";

  return (
    <div className="space-y-6">
      {/* Kinetic Studio Exam Header (Mockup §5) */}
      <div className="bento p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={a.kind === "topic_exam" ? "/student/examinations" : "/student/tests"}
              className="text-xs font-bold text-[var(--color-brand)] hover:underline"
            >
              ← Back to {a.kind === "topic_exam" ? "mock exams" : "tests"}
            </Link>
            {a.no_help && (
              <span className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color: "var(--color-warn)" }}>
                · 🔒 EXAM CONDITIONS · NO HINTS
              </span>
            )}
          </div>
          <h1 className="text-xl md:text-2xl font-black tracking-tight text-[var(--color-ink)]">
            {a.config?.title || (KIND_LABELS[a.kind] ?? a.kind)}
            {!a.config?.title && a.form_code ? ` · Form ${a.form_code}` : ""} ({a.total_marks} marks)
          </h1>
          <p className="text-xs text-[var(--color-muted)] font-medium">
            {a.items.length} questions · {a.total_marks} marks total
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {a.kind === "exam_style" && inProgress && a.config?.paper_ref ? <SittingClock assessmentId={a.id} /> : null}
          {(a.kind === "topic_exam" || (a.kind === "exam_style" && !a.config?.paper_ref)) &&
          inProgress &&
          a.started_at &&
          a.config?.duration_min ? (
            <ExamClock startedAt={a.started_at} durationMin={a.config.duration_min} />
          ) : null}
          {a.status === "draft" && (
            <Button disabled={busy} onClick={() => act("start")}>
              Start paper →
            </Button>
          )}
          {inProgress && (
            <Button variant="emerald" disabled={busy} onClick={() => act("submit")}>
              Submit paper ✓
            </Button>
          )}
          {submitted && a.items.some((i) => i.attempt_id && !i.evaluation_status) && (
            <Button disabled={Boolean(marking)} onClick={markAll}>
              {marking ?? "Mark my answers"}
            </Button>
          )}
          {submitted && a.score?.awarded !== null && (
            <Link
              href={`/student/tests/${a.id}/report`}
              className="btn-tactile inline-flex min-h-[44px] items-center rounded-xl px-4 text-xs font-extrabold"
            >
              In-Depth Report 📊
            </Link>
          )}
          {a.score && (
            <div className="soft-box rounded-2xl px-4 py-2">
              <span className="text-[11px] text-[var(--color-muted)] font-semibold block">Total Score</span>
              {a.score.awarded === null ? (
                <span className="text-sm font-extrabold" style={{ color: "var(--color-warn)" }}>
                  Waiting for a check
                </span>
              ) : (
                <span className="font-mono text-lg font-black" style={{ color: "var(--color-good)" }}>
                  {a.score.awarded} / {a.score.available}
                </span>
              )}
              {a.score.awarded !== null && !a.score.final && (
                <span className="text-[10px] block font-semibold" style={{ color: "var(--color-warn)" }}>
                  (provisional)
                </span>
              )}
            </div>
          )}
        </div>
        {error ? <div className="w-full"><ErrorNote error={error} /></div> : null}
      </div>

      {/* Whole written paper visible, with a sticky Question Palette + Flag rail */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-6 items-start">
        <div className="space-y-4 min-w-0">
          {/* Mobile horizontal question palette */}
          <div className="lg:hidden sticky top-14 z-10 -mx-1 flex items-center gap-1.5 overflow-x-auto bg-white/95 px-1 py-2 backdrop-blur border-b border-slate-200">
            {a.items.map((item) => {
              const isAnswered = Boolean(item.attempt_id);
              const isFlagged = flagged.has(item.position);
              return (
                <button
                  key={item.position}
                  type="button"
                  onClick={() =>
                    document.getElementById(`exam-q-${item.position}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                  className={`flex-none h-8 min-w-[2.25rem] rounded-lg px-2 text-xs font-mono font-bold border transition cursor-pointer ${
                    isFlagged
                      ? "border-amber-400 bg-amber-100 text-amber-900"
                      : isAnswered
                        ? "border-emerald-400 bg-emerald-100 text-emerald-900"
                        : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  Q{item.position + 1}
                  {isFlagged ? "⚑" : ""}
                </button>
              );
            })}
          </div>

          {a.items.map((item) => {
            const isFlagged = flagged.has(item.position);
            return (
              <div key={item.position} id={`exam-q-${item.position}`} className="scroll-mt-24">
                <Card
                  title={`Question ${item.position + 1}`}
                  subtitle={`${item.marks} mark${item.marks === 1 ? "" : "s"}`}
                >
                  {inProgress && (
                    <div className="flex items-center justify-end -mt-2">
                      <button
                        type="button"
                        onClick={() => toggleFlag(item.position)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                          isFlagged
                            ? "border-amber-400 bg-amber-100 text-amber-900"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {isFlagged ? "⚑ Flagged for review" : "⚐ Flag for review"}
                      </button>
                    </div>
                  )}
                  {!item.question ? (
                    <div className="p-4 rounded-2xl bg-amber-50/60 border border-slate-200 text-xs text-slate-600 font-medium">
                      Tap &ldquo;Start test&rdquo; above to reveal this question.
                    </div>
                  ) : item.attempt_id ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200 text-sm font-medium text-emerald-900">
                        <Chip tone="good">Answered ✓</Chip>
                        {item.marks_awarded !== null && (
                          <span className="font-fun font-bold">
                            {item.marks_awarded} / {item.marks} marks
                          </span>
                        )}
                      </div>
                      {item.evaluation_id ? <ItemFeedback evaluationId={item.evaluation_id} subjectId={a.subject_id} /> : null}
                    </div>
                  ) : inProgress ? (
                    <AnswerBox
                      question={item.question}
                      assessmentId={a.id}
                      markNow={!a.no_help}
                      noHelp={a.no_help}
                      onAnswered={() => void test.reload()}
                    />
                  ) : (
                    <p className="text-sm text-slate-400 font-medium">Not answered.</p>
                  )}
                </Card>
              </div>
            );
          })}
        </div>

        {/* Sticky Desktop Question Palette (Mockup §5) */}
        <aside className="hidden lg:block sticky top-20 bento p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-extrabold text-[var(--color-ink)] border-b border-[var(--color-line)] pb-2">
            <span>Question palette</span>
            <span className="font-mono text-[var(--color-muted)]">
              {a.items.filter((i) => Boolean(i.attempt_id)).length} / {a.items.length}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 font-mono text-xs font-bold">
            {a.items.map((item) => {
              const isAnswered = Boolean(item.attempt_id);
              const isFlagged = flagged.has(item.position);
              return (
                <button
                  key={item.position}
                  type="button"
                  onClick={() =>
                    document.getElementById(`exam-q-${item.position}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                  className="h-9 rounded-lg flex items-center justify-center border transition cursor-pointer"
                  style={
                    isFlagged
                      ? { background: "var(--color-warn-soft)", borderColor: "var(--color-warn)", color: "var(--color-warn)" }
                      : isAnswered
                        ? { background: "var(--color-good-soft)", borderColor: "var(--color-good)", color: "var(--color-good)" }
                        : { background: "var(--color-tile)", borderColor: "var(--color-line)", color: "var(--color-ink)" }
                  }
                  title={`Question ${item.position + 1} (${item.marks} marks)`}
                >
                  {item.position + 1}
                  {isFlagged ? "⚑" : isAnswered ? "✓" : ""}
                </button>
              );
            })}
          </div>
          <div className="space-y-1 pt-2 border-t border-[var(--color-line)] text-[11px] text-[var(--color-muted)]">
            <div>🟢 Answered ({a.items.filter((i) => Boolean(i.attempt_id)).length}) · 🟡 Flagged ({flagged.size}) · ⚪ Left ({a.items.filter((i) => !i.attempt_id).length})</div>
          </div>
        </aside>
      </div>
    </div>
  );
}

// The marking of one answer, shown once the test is marked: her feedback, or what a provisional mark said without
// its number (AC-E6).
function ItemFeedback({ evaluationId, subjectId }: { evaluationId: string; subjectId: string }) {
  const evaluation = useApi<Evaluation>(`/evaluations/${evaluationId}`);
  if (!evaluation.data) return null;
  return <EvaluationCard evaluation={evaluation.data} subjectId={subjectId} />;
}
