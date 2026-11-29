"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { MathText } from "@/components/MathText";
import type { Lesson } from "@/lib/api";

// Strictly deterministic visual overview projected solely from the lesson's own verified sections, key terms,
// tables and worked examples — zero invented facts, zero LLM calls, works across every taught/explained topic.
export function TopicVisualMap({
  topicCode,
  topicTitle,
  lesson,
  readSections,
  onJumpToSection,
}: {
  topicCode?: string;
  topicTitle?: string;
  lesson: Lesson;
  readSections: Set<number>;
  onJumpToSection: (idx: number) => void;
}) {
  const [open, setOpen] = useState(true);
  const [layout, setLayout] = useState<"flow" | "mindmap">("flow");
  const [selected, setSelected] = useState<number>(0);

  const sections = lesson.sections;

  // Match each section to verified key_terms whose root term appears in that section's own text.
  const sectionTerms = useMemo(() => {
    return sections.map((sec) => {
      const hay = `${sec.heading} ${sec.definition} ${sec.body} ${sec.exam_tip}`.toLowerCase();
      return lesson.key_terms
        .filter((kt) => {
          const token = kt.term.toLowerCase().split(/\s+|\//)[0];
          return token && token.length >= 4 && hay.includes(token);
        })
        .slice(0, 3);
    });
  }, [sections, lesson.key_terms]);

  if (sections.length === 0) return null;

  const activeSec = sections[selected] ?? sections[0];
  const activeTables = lesson.tables.filter((t) => t.section === selected + 1).length;
  const activeExamples = lesson.worked_examples.filter((e) => e.section === selected + 1).length;

  return (
    <div className="bento overflow-hidden">
      {/* Compact Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] bg-[var(--color-tile)] px-4 py-3">
        <div className="flex items-center gap-2">
          <span aria-hidden="true">🗺️</span>
          <span className="text-[14.5px] font-extrabold text-[var(--color-ink)]">
            Visual Topic Map · {sections.length} verified steps
          </span>
          <span className="font-mono text-xs font-bold" style={{ color: "var(--color-good)" }}>
            {readSections.size} / {sections.length} read
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {open && (
            <div className="flex items-center gap-0.5 rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] p-0.5 text-[12.5px] font-bold">
              <button
                type="button"
                onClick={() => setLayout("flow")}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  layout === "flow"
                    ? "bg-[var(--color-brand)] text-[var(--color-on-brand)]"
                    : "text-[var(--color-ink-2)] hover:text-[var(--color-ink)]"
                }`}
              >
                Steps
              </button>
              <button
                type="button"
                onClick={() => setLayout("mindmap")}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  layout === "mindmap"
                    ? "bg-[var(--color-brand)] text-[var(--color-on-brand)]"
                    : "text-[var(--color-ink-2)] hover:text-[var(--color-ink)]"
                }`}
              >
                Mind-map
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] px-3 py-1 text-[12.5px] font-bold text-[var(--color-ink-2)] hover:opacity-90 cursor-pointer"
          >
            {open ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      {open && (
        <div className="p-4 space-y-4">
          {layout === "flow" ? (
            /* CONNECTED FLOWCHART VIEW */
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch gap-2">
              {sections.map((sec, idx) => {
                const isSelected = idx === selected;
                const isRead = readSections.has(idx);
                const hasTable = lesson.tables.some((t) => t.section === idx + 1);
                const hasExample = lesson.worked_examples.some((e) => e.section === idx + 1);
                return (
                  <div key={idx} className="flex items-center gap-2 sm:flex-1 sm:min-w-[10.5rem]">
                    <button
                      type="button"
                      onClick={() => setSelected(idx)}
                      className="w-full h-full text-left rounded-xl border-2 p-3 transition-all cursor-pointer flex flex-col justify-between gap-2"
                      style={
                        isSelected
                          ? {
                              background: "var(--color-brand-soft)",
                              borderColor: "var(--color-brand)",
                            }
                          : isRead
                            ? {
                                background: "var(--color-good-soft)",
                                borderColor: "var(--color-good)",
                              }
                            : {
                                background: "var(--color-tile)",
                                borderColor: "var(--color-line)",
                              }
                      }
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-md font-mono text-[11px] font-extrabold"
                          style={
                            isRead
                              ? { background: "var(--color-good)", color: "#fff" }
                              : isSelected
                                ? { background: "var(--color-brand)", color: "#fff" }
                                : { background: "var(--color-surface)", color: "var(--color-ink-2)" }
                          }
                        >
                          {isRead ? "✓" : `0${idx + 1}`}
                        </span>
                        <div className="flex items-center gap-1 text-[11px]">
                          {sec.definition && <span title="Definition">📘</span>}
                          {sec.mental_model && <span title="Analogy">🧠</span>}
                          {sec.exam_tip && <span title="Exam tip">⚠️</span>}
                          {hasTable && <span title="Comparison table">📊</span>}
                          {hasExample && <span title="Worked example">✏️</span>}
                        </div>
                      </div>
                      <div className="text-xs font-bold text-[var(--color-ink)] leading-snug line-clamp-2">
                        {sec.heading}
                      </div>
                    </button>
                    {idx < sections.length - 1 && (
                      <span className="hidden sm:inline text-slate-300 font-bold select-none">→</span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* BRANCHING MIND-MAP VIEW */
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-4">
              {/* Central Root Topic Node */}
              <div className="mx-auto max-w-lg rounded-xl border-2 border-slate-900 bg-slate-900 px-4 py-2.5 text-center text-white shadow-xs">
                {topicCode && (
                  <span className="mr-2 rounded bg-blue-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    {topicCode}
                  </span>
                )}
                <span className="text-xs md:text-sm font-extrabold">
                  {topicTitle || sections[0]?.heading}
                </span>
              </div>

              {/* Branching Section Nodes + Verified Key-Term Leaves */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {sections.map((sec, idx) => {
                  const isSelected = idx === selected;
                  const isRead = readSections.has(idx);
                  const terms = sectionTerms[idx] ?? [];
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelected(idx)}
                      className={`text-left rounded-xl border-2 p-3 transition cursor-pointer space-y-2 ${
                        isSelected
                          ? "border-blue-600 bg-white shadow-xs"
                          : "border-slate-200 bg-white/90 hover:border-blue-300"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold ${
                            isRead ? "bg-emerald-600 text-white" : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {isRead ? "✓" : idx + 1}
                        </span>
                        <span className="text-xs font-extrabold text-slate-900 leading-snug">{sec.heading}</span>
                      </div>
                      {terms.length > 0 && (
                        <div className="flex flex-wrap gap-1 pl-7">
                          {terms.map((t) => (
                            <span
                              key={t.term}
                              className="rounded-md border border-blue-200 bg-blue-50/80 px-2 py-0.5 text-[10px] font-bold text-blue-900"
                            >
                              {t.term}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Grounded Preview Bar for Selected Node */}
          {activeSec && (
            <div
              className="rounded-xl border p-3.5 space-y-2"
              style={{ background: "var(--color-brand-soft)", borderColor: "var(--color-brand)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-extrabold text-[var(--color-brand)]">
                    STEP 0{selected + 1}
                  </span>
                  <span className="text-xs md:text-sm font-extrabold text-[var(--color-ink)]">{activeSec.heading}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToSection(selected)}
                  className="btn-tactile rounded-lg px-3 py-1.5 text-[11px] font-extrabold cursor-pointer"
                >
                  Read full section ↓
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {activeSec.definition && (
                  <div className="rounded-lg border-l-3 border-l-[var(--color-brand)] bg-[var(--color-surface)] px-3 py-2 text-[var(--color-ink)]">
                    <span className="font-bold text-[var(--color-brand)] mr-1">Definition:</span>
                    <MathText text={activeSec.definition} className="inline" />
                  </div>
                )}
                {activeSec.mental_model && (
                  <div className="rounded-lg border border-purple-200 bg-purple-50/60 px-3 py-2 text-slate-800">
                    <span className="font-bold text-purple-900 mr-1">🧠 Think of it like:</span>
                    <MathText text={activeSec.mental_model} className="inline" />
                  </div>
                )}
                {!activeSec.definition && !activeSec.mental_model && activeSec.points[0] && (
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 md:col-span-2">
                    <MathText text={activeSec.points[0]} />
                  </div>
                )}
                {activeSec.exam_tip && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50/80 px-3 py-2 text-slate-800 md:col-span-2">
                    <span className="font-bold text-amber-900 mr-1">⚠️ Exam tip:</span>
                    <MathText text={activeSec.exam_tip} className="inline" />
                  </div>
                )}
              </div>

              {(activeTables > 0 || activeExamples > 0) && (
                <div className="flex flex-wrap gap-2 pt-0.5 text-[11px] font-semibold text-slate-600">
                  {activeTables > 0 && <span>📊 Includes {activeTables} comparison table</span>}
                  {activeExamples > 0 && <span>✏️ Includes {activeExamples} worked example</span>}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
