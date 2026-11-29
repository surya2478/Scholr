"use client";

import { useEffect, useState } from "react";
import { useMe } from "@/components/AppShell";
import { ChapterTopicSelector } from "@/components/curriculum/ChapterTopicSelector";
import { Button, ErrorNote } from "@/components/ui";
import { api, type SubjectTree } from "@/lib/api";
import { useApi } from "@/lib/useApi";

// Lets a student add her own upcoming school test directly via POST /upcoming-assessments.
// The planner (planner/engine.py) lifts the topics a test names once it is within 14 days (+3 priority, uncapped).
// It lifts nothing for a test that names no topics, so at least one is required here.
export function AddSchoolTestModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const me = useMe();
  const enrollments = me?.student?.enrollments ?? [];
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedObjectiveIds, setSelectedObjectiveIds] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const tree = useApi<SubjectTree>(open && subjectId ? `/subjects/${subjectId}/tree` : null);

  useEffect(() => {
    if (open && enrollments.length > 0 && !subjectId) {
      setSubjectId(enrollments[0].subject_id);
    }
    if (open && !dueDate) {
      const nextWeek = new Date();
      nextWeek.setDate(nextWeek.getDate() + 5);
      setDueDate(nextWeek.toISOString().slice(0, 10));
    }
  }, [open, enrollments, subjectId, dueDate]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!subjectId || !title.trim() || !dueDate || selectedObjectiveIds.size === 0) return;
    setSaving(true);
    setError(null);
    try {
      await api("/upcoming-assessments", {
        method: "POST",
        json: {
          subject_id: subjectId,
          title: title.trim(),
          due_at: new Date(`${dueDate}T09:00:00`).toISOString(),
          objective_ids: Array.from(selectedObjectiveIds),
          notes: notes.trim() || null,
        },
      });
      setTitle("");
      setNotes("");
      setSelectedObjectiveIds(new Set());
      onCreated();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="bento w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-line)] pb-3">
          <div>
            <h2 className="text-lg font-black text-[var(--color-ink)]">Add a school test</h2>
            <p className="text-xs text-[var(--color-muted)]">
              Pick what it covers. From the next plan on, those topics move up while the test is within 14 days.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-bold text-[var(--color-muted)] hover:bg-[var(--color-tile)] cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-bold text-[var(--color-ink)]">
              Subject
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setSelectedObjectiveIds(new Set());
                }}
                className="h-10 rounded-xl border border-[var(--color-line)] bg-[var(--color-tile)] px-3 text-xs font-semibold text-[var(--color-ink)] outline-none focus:border-[var(--color-brand)]"
                required
              >
                {enrollments.map((e) => (
                  <option key={e.subject_id} value={e.subject_id}>
                    {e.subject_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
              Test date
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600"
                required
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
            Test title
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Sociology Ch 1–2 Class Test"
              maxLength={200}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-blue-600"
              required
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-bold text-slate-700 block">
              Chapters / topics it covers (pick at least one)
            </span>
            <ChapterTopicSelector
              tree={tree.data}
              loading={tree.loading}
              selectedObjectiveIds={selectedObjectiveIds}
              onChangeSelectedObjectives={setSelectedObjectiveIds}
              accentColor="indigo"
            />
          </div>

          <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
            Notes (optional)
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Paper 1 style, 45 minutes"
              maxLength={1000}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-normal text-slate-900 outline-none focus:border-blue-600"
            />
          </label>

          {error ? <ErrorNote error={error} /> : null}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving || !title.trim() || !subjectId || !dueDate || selectedObjectiveIds.size === 0}
            >
              {saving ? "Saving…" : "Save school test"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
