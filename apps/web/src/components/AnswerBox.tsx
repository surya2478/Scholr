"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, type Attempt, type Evaluation, type Question } from "@/lib/api";
import { getToken } from "@/lib/session";
import { tutorHref } from "@/lib/tutor";
import { useWorkingTime } from "@/lib/workingTime";
import { useMe } from "./AppShell";
import { BookmarkButton } from "./BookmarkButton";
import { CommandWordRubric } from "./CommandWordRubric";
import { EvaluationCard } from "./EvaluationCard";
import { MathField } from "./MathField";
import { MathText } from "./MathText";
import { PhotoAnswer } from "./PhotoAnswer";
import { Button, ErrorNote } from "./ui";

const EXPRESSION_STRATEGIES = [
  { label: "Factorise or rearrange", emoji: "📐" },
  { label: "Substitution / elimination", emoji: "🔄" },
  { label: "Sketch a diagram", emoji: "📊" },
  { label: "Formula & unit check", emoji: "⚡" },
  { label: "Symmetry or boundary check", emoji: "🎯" },
];

const HELP_LABELS: Record<number, string> = {
  0: "Tutor prompt",
  1: "Nudge",
  2: "Hint",
  3: "Similar example",
  4: "Next step",
  5: "Full solution",
};

type HintMessage = {
  content: string;
  assistance_level: number;
  citations: { source_title: string; printed_page: number | null; heading_path: string | null }[];
};

type HelpTurn = {
  kind: string;
  reply: HintMessage;
  check_question?: string | null;
};

// One question: streamlined input (working optional on 1-2 mark items, Polya planning only for expression subjects
// with 3+ marks), compact pre-answer confidence (AC-L4), and inline Tutor hints routed through the existing
// Tutor practice session (`POST /tutor/sessions/{id}/help`) so help_given events feed mastery & independence.
export function AnswerBox({
  question,
  sessionId,
  assessmentId,
  markNow = true,
  noHelp = false,
  onAnswered,
}: {
  question: Question;
  sessionId?: string;
  assessmentId?: string;
  markNow?: boolean;
  noHelp?: boolean;
  onAnswered?: (attempt: Attempt, evaluation: Evaluation | null) => void;
}) {
  const me = useMe();
  const enrollments = me?.student?.enrollments ?? [];
  const expressionInput = enrollments.find((e) => e.subject_id === question.subject_id)?.answer_input === "expression";
  // Working starts hidden only where it earns nothing: a 1-mark item in a maths-style subject (2-mark items there
  // usually carry a method mark), or a 1-2 mark short answer elsewhere.
  const shortQuestion = expressionInput ? question.marks <= 1 : question.marks <= 2;

  const [confidence, setConfidence] = useState<number | null>(null);
  const clock = useWorkingTime();
  const [showStrategy, setShowStrategy] = useState(false);
  const [strategy, setStrategy] = useState<string | null>(null);
  const [showWorking, setShowWorking] = useState(!shortQuestion);
  const [working, setWorking] = useState("");
  const [line, setLine] = useState("");
  const [finalAnswer, setFinal] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [mode, setMode] = useState<"typed" | "photo">("typed");

  // Inline hint state backed by a real Tutor practice session
  const [hintSessionId, setHintSessionId] = useState<string | null>(sessionId ?? null);
  const [hints, setHints] = useState<HintMessage[]>([]);
  const [hintBusy, setHintBusy] = useState(false);
  const [hintError, setHintError] = useState<unknown>(null);
  // A session this box opened for hints is its own to close: ended when she submits or leaves the question, so
  // sessions do not pile up open. A session handed in by the page (sessionId) is the page's, and is left alone.
  const ownSession = useRef<string | null>(null);

  function endOwnSession() {
    const sid = ownSession.current;
    if (!sid) return;
    ownSession.current = null;
    void api(`/tutor/sessions/${sid}/end`, { method: "POST" }).catch(() => undefined);
  }

  useEffect(() => endOwnSession, []);

  // Inline source-page figure viewer for questions with diagrams (served behind auth)
  const [figurePage, setFigurePage] = useState<number | null>(null);
  const [figureUrl, setFigureUrl] = useState<string | null>(null);
  const [figureLoading, setFigureLoading] = useState(false);
  const [figureError, setFigureError] = useState<string | null>(null);
  const [figureZoom, setFigureZoom] = useState(false);

  useEffect(() => {
    return () => {
      if (figureUrl) URL.revokeObjectURL(figureUrl);
    };
  }, [figureUrl]);

  async function toggleSourcePage(pageNum: number) {
    if (figurePage === pageNum) {
      setFigurePage(null);
      return;
    }
    setFigurePage(pageNum);
    setFigureLoading(true);
    setFigureError(null);
    try {
      const token = getToken();
      const res = await fetch(`/api/questions/${question.id}/source-page/${pageNum}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Source page image is not available for this question.");
      const blob = await res.blob();
      const nextUrl = URL.createObjectURL(blob);
      setFigureUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    } catch (err) {
      setFigureError(err instanceof Error ? err.message : "Could not load source page.");
    } finally {
      setFigureLoading(false);
    }
  }

  const hintsAllowed = !noHelp && !submitted;

  function addLine() {
    if (!line.trim()) return;
    setWorking((w) => `${w}${w && !w.endsWith("\n") ? "\n" : ""}$${line}$\n`);
    setLine("");
  }

  async function requestInlineHint() {
    if (!hintsAllowed || hintBusy) return;
    setHintBusy(true);
    setHintError(null);
    try {
      let sid = hintSessionId;
      if (!sid) {
        const created = await api<{ id: string }>("/tutor/sessions", {
          method: "POST",
          json: {
            subject_id: question.subject_id,
            objective_id: question.objective_ids[0] ?? null,
            mode: "practice",
            item_id: question.id,
          },
        });
        sid = created.id;
        ownSession.current = sid;
        setHintSessionId(sid);
      }
      const draft = [working.trim(), finalAnswer.trim()].filter(Boolean).join("\n");
      const turn = await api<HelpTurn>(`/tutor/sessions/${sid}/help`, {
        method: "POST",
        json: { message: draft || null },
      });
      setHints((prev) => [...prev, turn.reply]);
    } catch (err) {
      setHintError(err);
    } finally {
      setHintBusy(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const answer = finalAnswer.trim();
    const effectiveSessionId = hintSessionId ?? sessionId ?? null;
    // The strategy chip helps her plan; it is not part of her answer, so it is never sent to the marker.
    try {
      const attempt = await api<Attempt>("/attempts", {
        method: "POST",
        json: {
          question_item_id: question.id,
          idempotency_key: crypto.randomUUID(),
          working: working || null,
          final_answer: answer ? (expressionInput ? `$${answer}$` : answer) : null,
          pre_confidence: confidence,
          session_id: effectiveSessionId,
          assessment_id: assessmentId ?? null,
          time_spent_s: clock.seconds(),
        },
      });
      setSubmitted(true);
      let result: Evaluation | null = null;
      if (markNow) {
        try {
          result = await api<Evaluation>(`/attempts/${attempt.id}/evaluate`, { method: "POST" });
          setEvaluation(result);
        } catch (err) {
          setError(
            err instanceof ApiError && err.status === 503
              ? new Error("Marking is unavailable right now — your answer is saved.")
              : err
          );
        }
      }
      onAnswered?.(attempt, result);
      endOwnSession();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4" onPointerDownCapture={clock.begin} onFocusCapture={clock.begin}>
      {/* Question Stem Card */}
      <div className="soft-box rounded-2xl p-4 md:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--color-muted)] border-b border-[var(--color-line)] pb-2.5">
          <div className="flex items-center gap-2">
            <span
              className="rounded-lg px-2.5 py-1 text-xs font-extrabold"
              style={{ background: "var(--color-good-soft)", color: "var(--color-good)" }}
            >
              Question
            </span>
            <CommandWordRubric question={question} />
          </div>
          <div className="flex items-center gap-2">
            <BookmarkButton question={question} />
            {question.calculator_allowed === false && (
              <span
                className="rounded-lg px-2.5 py-1 text-xs font-bold"
                style={{ background: "var(--color-warn-soft)", color: "var(--color-warn)" }}
              >
                No calculator
              </span>
            )}
            <span
              className="rounded-lg px-2.5 py-1 text-xs font-bold"
              style={{ background: "var(--color-brand-soft)", color: "var(--color-brand)" }}
            >
              {question.marks} mark{question.marks === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        {question.context && (
          <div className="text-xs text-[var(--color-ink-2)] leading-relaxed font-medium bg-[var(--color-surface)] p-3 rounded-xl border border-[var(--color-line)]">
            <MathText text={question.context} />
          </div>
        )}

        <div className="py-1 text-base md:text-lg text-[var(--color-ink)] font-bold leading-relaxed">
          <MathText text={question.stem} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-line)] text-xs text-[var(--color-muted)] font-medium">
          <span>
            {question.calculator_allowed === false
              ? "Work it out by hand, as on Paper 2: show every step."
              : question.calculator_allowed === true
                ? "Calculator allowed"
                : ""}
          </span>
          {question.has_diagram &&
            (question.source_pages && question.source_pages.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {question.source_pages.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void toggleSourcePage(p)}
                    className="rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer"
                    style={
                      figurePage === p
                        ? { background: "var(--color-brand)", borderColor: "var(--color-brand)", color: "#fff" }
                        : { background: "var(--color-surface)", borderColor: "var(--color-line)", color: "var(--color-ink)" }
                    }
                  >
                    🖼️ {figurePage === p ? `Hide paper page ${p}` : `View paper figure (p.${p})`}
                  </button>
                ))}
              </div>
            ) : (
              <span
                className="rounded-md px-2 py-0.5 font-bold"
                style={{ background: "var(--color-brand-soft)", color: "var(--color-brand)" }}
              >
                Original paper has diagram
              </span>
            ))}
        </div>

        {figurePage !== null && (
          <div className="rounded-xl border border-blue-200 bg-white p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">Original paper · Page {figurePage}</span>
              {figureUrl && (
                <button
                  type="button"
                  onClick={() => setFigureZoom(true)}
                  className="font-bold text-blue-700 hover:underline cursor-pointer"
                >
                  Zoom full screen ⤢
                </button>
              )}
            </div>
            {figureLoading && <p className="text-xs text-slate-500">Loading paper page…</p>}
            {figureError && <p className="text-xs text-rose-700 font-semibold">{figureError}</p>}
            {figureUrl && !figureLoading && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={figureUrl}
                alt={`Original paper page ${figurePage}`}
                onClick={() => setFigureZoom(true)}
                className="max-h-96 w-auto mx-auto rounded-lg border border-slate-200 cursor-zoom-in"
              />
            )}
          </div>
        )}

        {figureZoom && figureUrl && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
            onClick={() => setFigureZoom(false)}
          >
            <div className="relative max-h-[92vh] max-w-5xl overflow-auto rounded-2xl bg-white p-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-xs font-bold text-slate-700">Original paper · Page {figurePage}</span>
                <button
                  type="button"
                  onClick={() => setFigureZoom(false)}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  Close ✕
                </button>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={figureUrl} alt={`Original paper page ${figurePage}`} className="w-full h-auto rounded-lg" />
            </div>
          </div>
        )}
      </div>

      {/* Mode Switch + Optional Tools Row */}
      {!submitted && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-xs font-semibold bg-slate-100 p-1 rounded-xl border border-slate-200 w-fit">
            {(["typed", "photo"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg px-3 py-1.5 transition cursor-pointer font-bold ${
                  mode === m ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {m === "typed" ? "✍️ Type answer" : "📸 Photo of working"}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === "typed" && expressionInput && question.marks >= 3 && (
              <button
                type="button"
                onClick={() => setShowStrategy((s) => !s)}
                className="rounded-lg border border-purple-200 bg-purple-50/70 px-2.5 py-1.5 text-xs font-bold text-purple-800 hover:bg-purple-100 cursor-pointer transition"
              >
                {showStrategy ? "Hide method plan" : "🧠 Plan method (optional)"}
              </button>
            )}
            {hintsAllowed && (
              <button
                type="button"
                disabled={hintBusy}
                onClick={() => void requestInlineHint()}
                className="rounded-xl border px-3 py-1.5 text-xs font-bold disabled:opacity-50 cursor-pointer transition hover:opacity-90"
                style={{
                  background: "var(--color-brand-soft)",
                  borderColor: "var(--color-line)",
                  color: "var(--color-brand)",
                }}
              >
                {hintBusy
                  ? "Thinking…"
                  : hints.length === 0
                    ? "💡 Need a hint?"
                    : `💡 Next hint (${hints.length})`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Inline Tutor Hints (grounded, stored in the Tutor practice session) */}
      {hints.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-blue-900">
            <span>💡 Tutor hints on this question</span>
            <span className="font-normal text-blue-700 normal-case">Recorded in your session</span>
          </div>
          <ul className="space-y-2">
            {hints.map((h, i) => (
              <li key={i} className="rounded-xl border border-blue-100 bg-white p-3 text-xs text-slate-800 space-y-1.5">
                <span className="inline-block rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-blue-800">
                  {HELP_LABELS[h.assistance_level] ?? `Hint ${i + 1}`}
                </span>
                <MathText text={h.content} className="leading-relaxed" />
                {h.citations.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] text-slate-500">
                    {h.citations.map((c, j) => (
                      <span key={j} className="rounded bg-slate-100 px-2 py-0.5">
                        📖 {c.source_title}
                        {c.printed_page ? ` p.${c.printed_page}` : ""}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {hintError ? <ErrorNote error={hintError} /> : null}

      {!submitted && mode === "photo" && (
        <PhotoAnswer
          question={question}
          sessionId={hintSessionId ?? sessionId}
          assessmentId={assessmentId}
          markNow={markNow}
          onAnswered={() => onAnswered?.({ id: "", status: "photo", evaluation_id: null }, null)}
        />
      )}

      {!submitted && mode === "typed" && (
        <form onSubmit={submit} className="flex flex-col gap-3.5">
          {/* Confidence is asked before she works it out (AC-L4): rated afterwards it measures hindsight, and the
              calibration charts compare it with her marks. Compact, optional, but always first. */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-slate-500 mr-0.5">Before you start, how sure are you?</span>
              {[
                { label: "Not sure", emoji: "🤔" },
                { label: "A little", emoji: "🙂" },
                { label: "Fairly", emoji: "👍" },
                { label: "Very sure", emoji: "🚀" },
              ].map((item, i) => (
                <button
                  type="button"
                  key={item.label}
                  onClick={() => setConfidence(confidence === i + 1 ? null : i + 1)}
                  className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    confidence === i + 1
                      ? "border-blue-600 bg-blue-50 text-blue-900"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span>{item.emoji}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          {/* Optional Method Planner — strictly expression-input subjects with 3+ marks */}
          {expressionInput && question.marks >= 3 && showStrategy && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50/50 p-3 text-xs">
              <span className="font-bold text-purple-900 mr-1">Approach:</span>
              {EXPRESSION_STRATEGIES.map((item) => (
                <button
                  type="button"
                  key={item.label}
                  onClick={() => setStrategy(strategy === item.label ? null : item.label)}
                  className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 font-bold text-[11px] transition cursor-pointer ${
                    strategy === item.label
                      ? "border-purple-600 bg-purple-600 text-white"
                      : "border-purple-200 bg-white text-slate-700 hover:bg-purple-50"
                  }`}
                >
                  <span>{item.emoji}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Working Box — shown by default for 3+ marks, 1-click toggle for 1-2 marks */}
          {showWorking ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">
                  {expressionInput ? "Working / steps" : "Your answer / reasoning"}
                </label>
                {shortQuestion && (
                  <button
                    type="button"
                    onClick={() => setShowWorking(false)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    Hide working box
                  </button>
                )}
              </div>
              <textarea
                value={working}
                onChange={(e) => setWorking(e.target.value)}
                rows={shortQuestion ? 2 : 4}
                className="rounded-xl border border-slate-300 bg-white p-3 font-mono text-sm font-normal text-slate-800 focus:border-blue-500 outline-none transition-colors"
                placeholder={
                  expressionInput
                    ? "Show your steps here. Build a math line below and tap 'Add to working', or type directly."
                    : "Write your clear points and explanation here."
                }
              />

              {expressionInput && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                  <MathField value={line} onChange={setLine} label="Maths line for your working" className="flex-1" />
                  <Button type="button" variant="secondary" disabled={!line.trim()} onClick={addLine}>
                    Add line ↵
                  </Button>
                </div>
              )}

              {working.includes("$") && (
                <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
                  <span className="text-[10px] font-bold text-slate-400 block mb-1 uppercase tracking-wider">
                    Preview
                  </span>
                  <MathText text={working} />
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowWorking(true)}
              className="self-start text-xs font-bold text-blue-700 hover:underline cursor-pointer"
            >
              + Add working steps (optional)
            </button>
          )}

          {/* Direct Final Answer Input */}
          <div className="rounded-xl border-2 border-blue-200 bg-white p-3.5 space-y-1.5">
            <label className="block text-xs font-bold text-slate-900">
              {shortQuestion && !showWorking ? "Your answer" : "Final answer"}
            </label>
            {expressionInput ? (
              <MathField value={finalAnswer} onChange={setFinal} label="Final answer" />
            ) : (
              <input
                aria-label="Final answer"
                value={finalAnswer}
                onChange={(e) => setFinal(e.target.value)}
                placeholder="Type your answer…"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-blue-600"
              />
            )}
            {expressionInput && (
              <span className="text-[11px] text-slate-500 block">
                Tip: type <code className="font-mono bg-slate-100 px-1 rounded">/</code> for fraction,{" "}
                <code className="font-mono bg-slate-100 px-1 rounded">^</code> for power.
              </span>
            )}
          </div>

          <div className="flex justify-end pt-1">
            <Button disabled={busy || (!working.trim() && !finalAnswer.trim())} className="w-full sm:w-auto">
              {busy ? "Marking…" : markNow ? "Submit & mark" : "Save answer ✓"}
            </Button>
          </div>
        </form>
      )}

      {submitted && !markNow && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium flex items-center gap-2">
          <span>✓</span>
          <span>Answer saved. It will be marked after you submit your test.</span>
        </div>
      )}

      {busy && submitted && (
        <div className="flex items-center gap-2 text-sm text-slate-500 font-medium">
          <span className="animate-spin">🌀</span>
          <span>Checking your steps and mark scheme…</span>
        </div>
      )}

      {error ? <ErrorNote error={error} /> : null}
      {evaluation && <EvaluationCard evaluation={evaluation} confidence={confidence} subjectId={question.subject_id} />}
      {evaluation && !assessmentId && (
        <Link
          href={tutorHref({
            subjectId: question.subject_id,
            objectiveId: question.objective_ids[0],
            ask: `I answered this and want to understand the marking: ${question.stem}`,
          })}
          className="self-start text-xs font-bold text-blue-600 hover:underline"
        >
          Ask the Tutor about this answer →
        </Link>
      )}
    </div>
  );
}
