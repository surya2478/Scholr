"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { ActiveRecallDeck } from "@/components/learn/ActiveRecallDeck";
import { DialecticalCrucible } from "@/components/learn/DialecticalCrucible";
import { DualLensView } from "@/components/learn/DualLensView";
import { ExamLevel } from "@/components/learn/ExamLevel";
import { ExternalLessonView } from "@/components/learn/ExternalLessonView";
import { FormulaDrawer } from "@/components/learn/FormulaDrawer";
import { InventingToLearn } from "@/components/learn/InventingToLearn";
import { LessonAudioPlayer } from "@/components/learn/LessonAudioPlayer";
import { LessonNotes } from "@/components/learn/LessonNotes";
import { TopicQuestions } from "@/components/learn/TopicQuestions";
import { MasteryBadge } from "@/components/learn/Streams";
import { MathText } from "@/components/MathText";
import { Button, Card, Chip, Empty, ErrorNote } from "@/components/ui";
import { api, type Chapter, type Lesson, type ObjectiveCard, type SubjectLearn, type Topic } from "@/lib/api";
import { tutorHref } from "@/lib/tutor";
import { useApi } from "@/lib/useApi";

// Seconds on the page before the lesson counts as read (AC-U7: moves a topic to Introduced at most).
const READ_AFTER_S = 20;

type StudyTab = "notes" | "questions" | "flashcards" | "walkthrough" | "all";

type Neighbour = { id: string; code: string; statement: string };
type Place = { chapter: string; index: number; count: number; prev: Neighbour | null; next: Neighbour | null };

function chapterObjectives(chapter: Chapter): ObjectiveCard[] {
  return [...chapter.objectives, ...chapter.chapters.flatMap(chapterObjectives)];
}

// Where this topic sits in its subject, in the order the subject page lists topics: its chapter, its number in
// that chapter, and the topics either side (which may be in the next or previous chapter).
function placeOf(view: SubjectLearn | null | undefined, objectiveId: string): Place | null {
  if (!view) return null;
  const order: { o: ObjectiveCard; chapter: Chapter }[] = view.chapters.flatMap((chapter) =>
    chapterObjectives(chapter).map((o) => ({ o, chapter })),
  );
  const at = order.findIndex((x) => x.o.id === objectiveId);
  if (at < 0) return null;
  const chapter = order[at].chapter;
  const inChapter = order.filter((x) => x.chapter.id === chapter.id);
  const near = (x: { o: ObjectiveCard } | undefined): Neighbour | null =>
    x ? { id: x.o.id, code: x.o.code, statement: x.o.statement } : null;
  return {
    chapter: chapter.code ? `${chapter.code} ${chapter.name}` : chapter.name,
    index: inChapter.findIndex((x) => x.o.id === objectiveId) + 1,
    count: inChapter.length,
    prev: near(order[at - 1]),
    next: near(order[at + 1]),
  };
}

function LessonView({
  objectiveId,
  topicCode,
  topicTitle,
  lesson,
  askHref,
  explore,
  onStartQuestions,
  hasQuestions,
  next,
}: {
  objectiveId: string;
  topicCode?: string;
  topicTitle?: string;
  lesson: Lesson;
  askHref: ((q: string) => string) | null;
  explore: { subjectId: string; objectiveId: string } | null;
  onStartQuestions?: () => void;
  hasQuestions?: boolean;
  next: Neighbour | null;
}) {
  const [activeSectionIndex, setActiveSectionIndex] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [readCount, setReadCount] = useState({ read: 0, total: lesson.sections.length });
  const onReadCountChange = useCallback((read: number, total: number) => setReadCount({ read, total }), []);

  return (
    <div className="flex flex-col gap-4">
      {lesson.summary && (
        <div className="max-w-prose rounded-xl border-l-4 border-l-[var(--color-brand)] bg-[var(--color-brand-soft)] px-4 py-3.5 text-[16px] font-medium leading-relaxed text-[var(--color-ink)]">
          <div className="mb-1 text-[12px] font-extrabold uppercase tracking-wider text-[var(--color-brand)]">In one line</div>
          <MathText text={lesson.summary} />
        </div>
      )}

      {/* The voice and podcast stay one tap away instead of sitting above the notes */}
      <div>
        <button
          type="button"
          onClick={() => setListening((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
            listening ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          🎧 {listening ? "Hide audio" : "Listen to this lesson"}
        </button>
        {listening && (
          <div className="mt-3">
            <LessonAudioPlayer
              objectiveId={objectiveId}
              lesson={lesson}
              onSectionActive={(idx) => setActiveSectionIndex(idx)}
            />
          </div>
        )}
      </div>

      <LessonNotes
        objectiveId={objectiveId}
        topicCode={topicCode}
        topicTitle={topicTitle}
        lesson={lesson}
        askHref={askHref}
        explore={explore}
        activeSectionIndex={activeSectionIndex}
        onReadCountChange={onReadCountChange}
      />

      {/* One clear next step at the end of the notes */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="space-y-0.5">
          <p className="text-sm font-bold text-slate-900">
            {readCount.total > 0 && readCount.read >= readCount.total
              ? "All sections read — now check you can use it."
              : `You've ticked ${readCount.read} of ${readCount.total} sections as read.`}
          </p>
          <p className="text-xs text-slate-600">
            {hasQuestions
              ? "Start with the Easy questions; they are marked as soon as you answer."
              : next
              ? "No questions are set on this topic yet — carry on to the next topic."
              : "That's the last topic in this subject."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasQuestions && onStartQuestions && (
            <button
              type="button"
              onClick={onStartQuestions}
              className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-500 cursor-pointer transition"
            >
              ✍️ Try the Easy questions →
            </button>
          )}
          {next && (
            <Link
              href={`/student/learn/topic/${next.id}`}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
            >
              Next topic: {next.code} →
            </Link>
          )}
        </div>
      </div>

      <p className="text-[11px] text-slate-400">{lesson.note}</p>
    </div>
  );
}

export default function TopicPage() {
  const { id } = useParams<{ id: string }>();
  const topic = useApi<Topic>(`/learn/objectives/${id}`);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [activeTab, setActiveTab] = useState<StudyTab>("notes");

  const data = topic.data;
  const lesson = data?.lesson ?? null;
  const subjectView = useApi<SubjectLearn>(data ? `/learn/subjects/${data.subject.id}` : null);
  const place = useMemo(() => placeOf(subjectView.data, id), [subjectView.data, id]);

  const askHref = (q: string) =>
    tutorHref({ subjectId: data?.subject.id ?? "", objectiveId: id, about: data?.objective.statement, ask: q });

  // Detect the URL hash (#easy-1, #easy-2, #medium-1, #hard-1, #questions, #flashcards) to switch tabs
  useEffect(() => {
    function checkHash() {
      const hash = window.location.hash.replace(/^#/, "").toLowerCase();
      if (
        hash.startsWith("easy-") ||
        hash.startsWith("medium-") ||
        hash.startsWith("hard-") ||
        hash === "questions" ||
        hash === "part-exam" ||
        hash === "part-check"
      ) {
        setActiveTab("questions");
      } else if (hash === "flashcards" || hash === "part-recall") {
        setActiveTab("flashcards");
      } else if (hash === "walkthrough" || hash === "part-exam-level") {
        setActiveTab("walkthrough");
      } else if (hash) {
        setActiveTab("notes");
      }
    }
    checkHash();
    window.addEventListener("hashchange", checkHash);
    return () => window.removeEventListener("hashchange", checkHash);
  }, [id]);

  // With no part named in the link, the page opens where the server says: on the questions once she has read the
  // topic (answers before re-reading), on the notes before that. Decided once per topic, so a reload after an
  // answer does not pull her off the tab she is on.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!data || opened.current === id) return;
    opened.current = id;
    if (!window.location.hash) setActiveTab(data.opens_on === "questions" ? "questions" : "notes");
  }, [data, id]);

  // The lesson counts as read only after time with the notes on screen. Time spent answering is not reading.
  const reading = activeTab === "notes" || activeTab === "all";
  const recorded = useRef<string | null>(null);
  useEffect(() => {
    if (lesson?.status !== "ready" || !reading || recorded.current === id) return;
    const timer = window.setTimeout(() => {
      recorded.current = id;
      api(`/learn/objectives/${id}/read`, { method: "POST" }).catch(() => undefined);
    }, READ_AFTER_S * 1000);
    return () => window.clearTimeout(timer);
  }, [id, lesson?.status, reading]);

  async function writeLesson() {
    setWriting(true);
    setError(null);
    try {
      const written = await api<Lesson>(`/learn/objectives/${id}/lesson`, { method: "POST" });
      topic.setData((prev) => (prev ? { ...prev, lesson: written } : prev));
    } catch (err) {
      setError(err);
    } finally {
      setWriting(false);
    }
  }

  function openTab(tab: StudyTab, hash: string) {
    setActiveTab(tab);
    window.history.replaceState(null, "", `#${hash}`);
  }

  function startQuestions() {
    openTab("questions", "easy-1");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const bankIds = new Set<string>();
  if (data) {
    for (const c of [...data.check_yourself, ...data.exam_questions]) {
      bankIds.add(c.id);
    }
  }
  const totalQuestionCount =
    bankIds.size +
    (lesson?.worked_examples?.length ?? 0) +
    (lesson?.exam_answers?.length ?? 0);

  const tabClass = (active: boolean) =>
    `flex flex-none items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
      active ? "bg-slate-900 text-white shadow-2xs" : "bg-slate-100 text-slate-700 hover:bg-slate-200/80"
    }`;

  // The server's own breakdown of this page: Learn → Check yourself → Exam questions, with minutes and done.
  const STEP_TAB: Record<string, { tab: StudyTab; hash: string }> = {
    lesson: { tab: "notes", hash: "notes" },
    check: { tab: "questions", hash: "easy-1" },
    exam: { tab: "questions", hash: "questions" },
  };

  return (
    <div className="space-y-5">
      {topic.error ? <ErrorNote error={topic.error} /> : null}
      {topic.loading && <p className="text-sm text-slate-500">Loading topic…</p>}
      {data && (
        <>
          {/* Topic Studio Header Card + Server Stepper + Mode Tabs (Kinetic Studio Full §4) */}
          <section className="bento p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--color-muted)]">
              <div className="flex flex-wrap items-center gap-1.5">
                <Link
                  href={`/student/learn/subject/${data.subject.id}`}
                  className="font-bold text-[var(--color-brand)] hover:underline"
                >
                  {data.subject.name}
                </Link>
                {data.path.map((segment, i) => (
                  <span key={i} className="flex items-center gap-1.5">
                    <span aria-hidden="true">›</span>
                    <span>{segment}</span>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2">
                {place && (
                  <span className="rounded-lg bg-[var(--color-tile)] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[var(--color-ink-2)]">
                    Topic {place.index} of {place.count}
                  </span>
                )}
                {data.tutor_available && (
                  <Link
                    href={askHref("I have a doubt about this topic.")}
                    className="rounded-lg px-2.5 py-0.5 text-[11px] font-bold transition hover:opacity-90"
                    style={{ background: "var(--color-brand-soft)", color: "var(--color-brand)" }}
                  >
                    🤖 Ask Tutor
                  </Link>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-3">
              <h1 className="text-xl md:text-2xl font-black tracking-tight text-[var(--color-ink)] leading-snug">
                <span
                  className="mr-2.5 inline-block rounded-xl px-2.5 py-0.5 align-middle font-mono text-base font-extrabold text-white shadow-xs"
                  style={{ background: "linear-gradient(135deg,#EC4899,#8B5CF6)" }}
                >
                  {data.objective.code}
                </span>
                {data.objective.statement}
              </h1>

              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                {data.subject.stage !== "external" && (
                  <MasteryBadge level={data.objective.mastery_level} name={data.objective.mastery_name} />
                )}
                {data.minutes > 0 && (
                  <span className="rounded-full border border-[var(--color-line)] bg-[var(--color-tile)] px-3 py-1 text-xs font-bold text-[var(--color-ink-2)]">
                    ⏱ ~{data.minutes} min
                  </span>
                )}
              </div>
            </div>

            {/* Real Server Stepper: Learn → Check yourself → Exam questions */}
            {data.steps.length > 0 && data.subject.stage !== "external" && (
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                {data.steps.map((step, idx) => {
                  const target = STEP_TAB[step.key];
                  return (
                    <span key={step.key} className="inline-flex items-center gap-2">
                      {idx > 0 && <span className="text-[var(--color-muted)]" aria-hidden="true">→</span>}
                      <button
                        type="button"
                        onClick={() => target && openTab(target.tab, target.hash)}
                        className="rounded-xl border px-3 py-1.5 transition cursor-pointer"
                        style={
                          step.done
                            ? {
                                background: "var(--color-good-soft)",
                                borderColor: "var(--color-good)",
                                color: "var(--color-good)",
                              }
                            : idx === 0 || data.steps[idx - 1]?.done
                              ? {
                                  background: "var(--color-tile)",
                                  borderColor: "var(--color-line)",
                                  color: "var(--color-ink)",
                                }
                              : {
                                  background: "transparent",
                                  borderColor: "var(--color-line)",
                                  color: "var(--color-muted)",
                                }
                        }
                      >
                        {step.done ? "✓ " : ""}
                        {idx + 1}. {step.label}
                        {step.minutes > 0 ? ` · ${step.minutes}m` : ""}
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Topic Mode Tabs */}
            {data.subject.stage !== "external" && (
              <nav
                aria-label="Parts of this topic"
                className="flex items-center gap-2 overflow-x-auto pt-3 border-t border-[var(--color-line)] text-xs font-extrabold"
              >
                <button
                  type="button"
                  aria-current={activeTab === "notes" ? "true" : undefined}
                  onClick={() => openTab("notes", "notes")}
                  className="topic-part cursor-pointer flex-none"
                >
                  📖 Revision Notes
                </button>

                {data.subject.stage === "taught" && (
                  <button
                    type="button"
                    aria-current={activeTab === "questions" ? "true" : undefined}
                    onClick={() => {
                      setActiveTab("questions");
                      if (!window.location.hash.match(/^#(easy|medium|hard)-\d+$/)) {
                        window.history.replaceState(null, "", "#easy-1");
                      }
                    }}
                    className="topic-part cursor-pointer flex-none"
                  >
                    ✍️ Topic Questions ({totalQuestionCount})
                  </button>
                )}

                {lesson?.status === "ready" && (
                  <button
                    type="button"
                    aria-current={activeTab === "flashcards" ? "true" : undefined}
                    onClick={() => openTab("flashcards", "flashcards")}
                    className="topic-part cursor-pointer flex-none"
                  >
                    🗂️ Flashcards ({lesson.key_terms.length})
                  </button>
                )}

                {(data.exam_level || data.crucible) && (
                  <button
                    type="button"
                    aria-current={activeTab === "walkthrough" ? "true" : undefined}
                    onClick={() => openTab("walkthrough", "walkthrough")}
                    className="topic-part cursor-pointer flex-none"
                  >
                    🎯 Walkthrough
                  </button>
                )}

                <button
                  type="button"
                  aria-current={activeTab === "all" ? "true" : undefined}
                  onClick={() => openTab("all", "all")}
                  className="topic-part cursor-pointer flex-none ml-auto"
                >
                  All on one page
                </button>
              </nav>
            )}
          </section>

          {data.notice && <Empty>{data.notice}</Empty>}

          {data.external && (
            <ExternalLessonView
              lesson={data.external}
              subjectId={data.subject.id}
              objectiveId={data.objective.id}
              title={data.objective.statement}
              onChanged={() => void topic.reload()}
            />
          )}

          {/* TAB 1: REVISION NOTES */}
          {(activeTab === "notes" || activeTab === "all") && data.lesson_available && (
            <section id="part-lesson" className="scroll-mt-24 space-y-5">
              <Card>
                {error ? <ErrorNote error={error} /> : null}
                {!lesson && (
                  <div className="flex flex-col items-start gap-2">
                    <p className="text-sm text-slate-600">No lesson has been written for this topic yet.</p>
                    <Button onClick={writeLesson} disabled={writing}>
                      {writing ? "Writing from your books… (about 20 s)" : "Write this lesson"}
                    </Button>
                  </div>
                )}
                {lesson?.status === "not_enough_material" && (
                  <Empty>
                    Your course books don&apos;t cover this topic well enough for Scholr to write a lesson it can stand behind.
                    Try the Topic Questions tab above, or ask the AI Mentor.
                  </Empty>
                )}
                {lesson?.status === "ready" && (
                  <LessonView
                    objectiveId={id}
                    topicCode={data.objective.code}
                    topicTitle={data.objective.statement}
                    lesson={lesson}
                    askHref={data.tutor_available ? askHref : null}
                    explore={
                      data.tutor_available ? { subjectId: data.subject.id, objectiveId: data.objective.id } : null
                    }
                    hasQuestions={data.subject.stage === "taught" && totalQuestionCount > 0}
                    onStartQuestions={startQuestions}
                    next={place?.next ?? null}
                  />
                )}
              </Card>

              <DualLensView
                subject={data.subject}
                objective={data.objective}
                connections={data.connections}
                lesson={lesson}
                examLevel={data.exam_level}
              />
            </section>
          )}

          {/* TAB 2: TOPIC QUESTIONS (Easy / Medium / Hard + #easy-1, #easy-2...) */}
          {(activeTab === "questions" || activeTab === "all") && data.subject.stage === "taught" && (
            <section id="part-questions" className="scroll-mt-24 space-y-5">
              {activeTab === "questions" && data.opens_on === "questions" && data.lesson_available && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/60 px-4 py-3">
                  <p className="text-sm text-slate-800">
                    <span className="font-bold">You&apos;ve read this topic before.</span> Try these from memory first —
                    getting an answer out of your head does more than reading the notes again.
                  </p>
                  <button
                    type="button"
                    onClick={() => openTab("notes", "notes")}
                    className="rounded-xl border border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-50 cursor-pointer transition"
                  >
                    Stuck? Open the notes
                  </button>
                </div>
              )}
              <TopicQuestions
                topicName={data.objective.statement}
                topicCode={data.objective.code}
                subjectName={data.subject.name}
                subjectCode={data.subject.code}
                syllabusCode={data.subject.syllabus_code}
                checkYourself={data.check_yourself}
                examQuestions={data.exam_questions}
                lesson={lesson}
                askHref={askHref}
                onQuestionAnswered={() => void topic.reload()}
              />

              {data.mistakes.length > 0 && (
                <Card title="🔁 Your Recorded Mistakes on This Topic" subtitle="Patterns from your marked answers" tone="amber">
                  <ul className="flex flex-col gap-2">
                    {data.mistakes.map((m, i) => (
                      <li key={i} className="flex items-start justify-between gap-3 text-sm text-slate-700">
                        <MathText text={m.description} />
                        <Chip tone={m.status === "open" ? "warn" : "good"}>
                          {m.occurrences}× · {m.status}
                        </Chip>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </section>
          )}

          {/* TAB 3: FLASHCARDS & ACTIVE RECALL */}
          {(activeTab === "flashcards" || activeTab === "all") && lesson?.status === "ready" && (
            <section id="part-recall" className="scroll-mt-24">
              <ActiveRecallDeck lesson={lesson} />
            </section>
          )}

          {/* TAB 4: EXAM WALKTHROUGH & CRUCIBLE */}
          {(activeTab === "walkthrough" || activeTab === "all") && (
            <section id="part-exam-level" className="scroll-mt-24 space-y-5">
              {data.exam_level && (
                <Card
                  title="🎯 Exam Level & Official Past-Paper Walkthrough"
                  subtitle="How Cambridge examines this topic, and a real past-paper question solved step-by-step"
                  tone="purple"
                >
                  <ExamLevel data={data.exam_level} askHref={data.tutor_available ? askHref : null} />
                </Card>
              )}

              {data.crucible && <DialecticalCrucible crucible={data.crucible} />}

              <InventingToLearn statement={data.objective.statement} />
            </section>
          )}

          {data.connections.length > 0 && !data.connections.some((c) => c.subject_name.toLowerCase().includes("iit")) && (
            <Card title="🔗 Cross-Subject Connections" subtitle="The same concept in your other subjects" tone="purple">
              <ul className="flex flex-col gap-2">
                {data.connections.map((c) => (
                  <li key={c.objective_id}>
                    <Link
                      href={`/student/learn/topic/${c.objective_id}`}
                      className="flex flex-col rounded-xl px-2 py-1.5 hover:bg-purple-50"
                    >
                      <span className="text-sm font-semibold text-slate-900">
                        {c.subject_name} · {c.objective_code} {c.statement}
                      </span>
                      <span className="text-xs text-slate-500">Shared idea: {c.concept}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Previous / next topic, in the subject's own order */}
          {place && (place.prev || place.next) && (
            <nav className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs" aria-label="Topic navigation">
              {place.prev ? (
                <Link
                  href={`/student/learn/topic/${place.prev.id}`}
                  className="bento group p-4 transition hover:border-[var(--color-brand)]"
                >
                  <div className="font-semibold text-[var(--color-muted)]">← Previous topic</div>
                  <div className="mt-1 text-sm font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brand)]">
                    <span className="font-mono">{place.prev.code}</span> {place.prev.statement}
                  </div>
                </Link>
              ) : (
                <span />
              )}
              {place.next && (
                <Link
                  href={`/student/learn/topic/${place.next.id}`}
                  className="bento group p-4 text-right transition hover:border-[var(--color-brand)]"
                >
                  <div className="font-semibold text-[var(--color-muted)]">Next topic →</div>
                  <div className="mt-1 text-sm font-bold text-[var(--color-brand)]">
                    <span className="font-mono">{place.next.code}</span> {place.next.statement}
                  </div>
                </Link>
              )}
            </nav>
          )}

          <FormulaDrawer lesson={lesson} />
        </>
      )}
    </div>
  );
}
