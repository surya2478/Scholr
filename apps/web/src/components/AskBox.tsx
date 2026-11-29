"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { Icon } from "./icons";

type Choice = { subject_id: string; subject_name: string; objective_id: string | null; objective_code: string | null; label: string };
type Route = {
  source: string;
  intent: string;
  subject_id: string | null;
  objective_id: string | null;
  choices: Choice[];
  assessment_id: string | null;
};

// Top-bar search/ask input: the Master Router decides where the question goes (ARCHITECTURE §7).
export function AskBox() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [choices, setChoices] = useState<Choice[]>([]);
  const [busy, setBusy] = useState(false);

  function go(route: { intent: string; subject_id: string | null; objective_id?: string | null; assessment_id?: string | null }, message: string) {
    const params = new URLSearchParams({ q: message });
    if (route.subject_id) params.set("subject", route.subject_id);
    if (route.objective_id) params.set("objective", route.objective_id);
    const target =
      route.assessment_id ? `/student/tests/${route.assessment_id}`
      : route.intent === "practice" || route.intent === "help_on_attempt" || route.intent === "check_answer" ? `/student/practice?${params}`
      : route.intent === "plan" ? "/student"
      : route.intent === "progress" ? "/student/progress"
      : `/student/tutor?${params}`;
    setChoices([]);
    setText("");
    router.push(target);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const message = text.trim();
    if (!message) return;
    setBusy(true);
    try {
      const route = await api<Route>("/route", { method: "POST", json: { message } });
      if (route.source === "ask" || (route.choices.length > 0 && !route.objective_id && route.source !== "session")) {
        setChoices(route.choices);
      } else {
        go(route, message);
      }
    } catch {
      go({ intent: "explain", subject_id: null }, message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative w-full max-w-md">
      <form
        onSubmit={submit}
        className="flex h-11 items-center gap-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-tile)] px-3 focus-within:border-[var(--color-brand)] transition-colors"
      >
        <span className="text-sm" aria-hidden="true">🔍</span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          type="search"
          aria-label="Find a topic or ask the Tutor"
          placeholder="Search a topic or ask the Tutor…"
          className="min-w-0 flex-1 bg-transparent text-[14.5px] font-medium text-[var(--color-ink)] placeholder:text-[var(--color-muted)] outline-none"
        />
        {text.trim() && (
          <button
            disabled={busy}
            className="h-8 rounded-lg bg-[var(--color-brand)] px-3 text-xs font-bold text-[var(--color-on-brand)] disabled:opacity-40 cursor-pointer transition"
          >
            {busy ? "…" : "Go"}
          </button>
        )}
      </form>
      {choices.length > 0 && (
        <div className="absolute left-0 right-0 top-12 z-30 flex flex-col gap-1 rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] p-2 shadow-xl">
          <p className="px-2.5 py-1 text-xs font-bold text-[var(--color-muted)]">Choose a topic:</p>
          {choices.map((c) => (
            <button
              key={`${c.subject_id}${c.objective_id ?? ""}`}
              onClick={() => go({ intent: "explain", subject_id: c.subject_id, objective_id: c.objective_id }, text)}
              className="rounded-xl px-3 py-2 text-left text-[14px] font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-brand)] cursor-pointer transition"
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
