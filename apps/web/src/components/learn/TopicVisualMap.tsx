"use client";

import { useMemo, useState } from "react";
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
    <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
      {/* Compact Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-sm">🗺️</span>
          <span className="text-xs font-extrabold text-slate-900">
            Visual topic map
          </span>
          <span className="font-mono text-[11px] font-semibold text-slate-500">
            · {sections.length} steps
            {lesson.key_terms.length > 0 ? ` · ${lesson.key_terms.length} terms` : ""}
            {lesson.tables.length > 0 ? ` · ${lesson.tables.length} table${lesson.tables.length === 1 ? "" : "s"}` : ""}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {open && (
            <div className="flex items-center gap-0.5 rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setLayout("flow")}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  layout === "flow" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Flowchart
              </button>
              <button
                type="button"
                onClick={() => setLayout("mindmap")}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  layout === "mindmap" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Mind-map
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            {open ? "Hide" : "Show map"}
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
                      className={`w-full h-full text-left rounded-xl border-2 p-3 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        isSelected
                          ? "border-blue-600 bg-blue-50/70 shadow-xs"
                          : isRead
                            ? "border-emerald-200 bg-emerald-50/30 hover:border-blue-300"
                            : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-md font-mono text-[11px] font-extrabold ${
                            isRead
                              ? "bg-emerald-600 text-white"
                              : isSelected
                                ? "bg-blue-600 text-white"
                                : "bg-slate-100 text-slate-700"
                          }`}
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
                      <div className="text-xs font-bold text-slate-900 leading-snug line-clamp-2">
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
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-extrabold text-blue-700">
                    STEP 0{selected + 1}
                  </span>
                  <span className="text-xs md:text-sm font-extrabold text-slate-900">{activeSec.heading}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToSection(selected)}
                  className="rounded-lg bg-blue-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-blue-500 cursor-pointer transition"
                >
                  Read full section ↓
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {activeSec.definition && (
                  <div className="rounded-lg border-l-3 border-l-blue-600 bg-white px-3 py-2 text-slate-800">
                    <span className="font-bold text-blue-800 mr-1">Definition:</span>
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
