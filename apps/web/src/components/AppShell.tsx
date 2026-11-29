"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { api, type Me } from "@/lib/api";
import { localSignInEnabled } from "@/lib/auth";
import { devSignIn, type DevRole } from "@/lib/devAuth";
import { clearToken, getToken } from "@/lib/session";
import type { Stream } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { AskBox } from "./AskBox";
import { Icon, type IconName } from "./icons";

const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext);

type ThemeMode = "light" | "dark";
const THEME_STORAGE_KEY = "scholr:theme-mode:v1";

type SubItem = { href: string; label: string; exact?: boolean; group?: string };
type WorkspaceItem = {
  href: string;
  label: string;
  shortLabel?: string;
  icon: IconName;
  match: (pathname: string) => boolean;
  subItems?: SubItem[];
};

const STUDENT_WORKSPACES: WorkspaceItem[] = [
  {
    href: "/student",
    label: "Today",
    icon: "today",
    match: (p) => p === "/student",
  },
  {
    href: "/student/learn",
    label: "Subjects",
    icon: "learn",
    match: (p) => p.startsWith("/student/learn") || p.startsWith("/student/iit"),
    subItems: [
      { href: "/student/learn", label: "All subjects", exact: true },
      { href: "/student/iit", label: "IIT classes" },
    ],
  },
  {
    href: "/student/practice/daily",
    label: "Practice",
    icon: "pen",
    match: (p) =>
      p.startsWith("/student/practice") ||
      p.startsWith("/student/papers") ||
      p.startsWith("/student/examinations") ||
      p.startsWith("/student/tests") ||
      p.startsWith("/student/homework") ||
      p.startsWith("/student/notebooks"),
    subItems: [
      { href: "/student/practice/daily", label: "Today's set", exact: true },
      { href: "/student/practice", label: "Question bank", exact: true },
      { href: "/student/papers", label: "Past papers" },
      { href: "/student/examinations", label: "Mock exam & sitting" },
      { href: "/student/tests", label: "Tests & schedule" },
      { href: "/student/homework", label: "My homework" },
      { href: "/student/notebooks", label: "My notebooks" },
    ],
  },
  {
    href: "/student/tutor",
    label: "Tutor",
    icon: "tutor",
    match: (p) => p.startsWith("/student/tutor"),
  },
  {
    href: "/student/progress",
    label: "Progress",
    icon: "progress",
    match: (p) => p.startsWith("/student/progress") || p.startsWith("/student/mistakes"),
    subItems: [
      { href: "/student/progress", label: "My progress", exact: true },
      { href: "/student/mistakes", label: "My mistakes" },
    ],
  },
];

const PARENT_WORKSPACES: WorkspaceItem[] = [
  {
    href: "/parent",
    label: "Overview",
    icon: "today",
    match: (p) => p === "/parent",
  },
  {
    href: "/parent/review",
    label: "Check marks",
    shortLabel: "Review",
    icon: "check",
    match: (p) => p.startsWith("/parent/review"),
  },
  {
    href: "/parent/summary",
    label: "Progress",
    icon: "progress",
    match: (p) =>
      p.startsWith("/parent/summary") ||
      p.startsWith("/parent/iit") ||
      p.startsWith("/parent/notes"),
    subItems: [
      { href: "/parent/summary", label: "Monthly summary", exact: true },
      { href: "/parent/iit", label: "IIT classes" },
      { href: "/parent/notes", label: "Learning notes" },
    ],
  },
  {
    href: "/parent/schedule",
    label: "Schedule & exams",
    shortLabel: "Schedule",
    icon: "calendar",
    match: (p) =>
      p.startsWith("/parent/schedule") ||
      p.startsWith("/parent/examinations") ||
      p.startsWith("/parent/tests"),
    subItems: [
      { href: "/parent/schedule", label: "Timetable", exact: true },
      { href: "/parent/examinations", label: "Mock exams" },
      { href: "/parent/tests", label: "Tests" },
    ],
  },
  {
    href: "/parent/safety",
    label: "Safety",
    icon: "shield",
    match: (p) => p.startsWith("/parent/safety"),
  },
];

// Kinetic Studio menu icons (the approved Gemini mockup).
const WORKSPACE_EMOJI: Record<string, string> = {
  "/student": "⚡",
  "/student/learn": "📚",
  "/student/practice/daily": "🎯",
  "/student/tutor": "🤖",
  "/student/progress": "📈",
  "/parent": "🏠",
  "/parent/review": "✅",
  "/parent/summary": "📈",
  "/parent/schedule": "📅",
  "/parent/safety": "🛡️",
};

/** "Year 10" -> "Y10" for the brand badge; empty when the year has no number. */
function yearBadge(yearGroup: string | undefined): string {
  const n = (yearGroup ?? "").match(/\d+/)?.[0];
  return n ? `Y${n}` : "";
}

/** "IGCSE Sociology" + "0495" -> "Sociology 0495 (Chapters)". */
function chaptersLabel(name: string, code: string): string {
  const number = code.match(/\d{4}/)?.[0];
  return `${name.replace(/^IGCSE\s+/i, "")}${number ? ` ${number}` : ""} (Chapters)`;
}

export function AppShell({ audience, children }: { audience: "student" | "parent"; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [switchable, setSwitchable] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>("light");
  // Syllabus codes for the "Sociology 0495 (Chapters)" links; shared with the pages' own copy of this request.
  const streams = useApi<Stream[]>(audience === "student" && me ? "/learn/streams" : null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
      if (saved === "dark" || saved === "light") {
        setTheme(saved);
        document.documentElement.dataset.theme = saved;
      } else {
        document.documentElement.dataset.theme = "light";
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function toggleTheme() {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    localSignInEnabled()
      .then((local) => setSwitchable(!local))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/");
      return;
    }
    api<Me>("/me")
      .then((value) => {
        const isStudent = value.user.role === "student";
        if (value.user.role === "admin") router.replace("/admin/registrations");
        else if (audience === "student" && !isStudent) router.replace("/parent");
        else if (audience === "parent" && isStudent) router.replace("/student");
        else setMe(value);
      })
      .catch(() => {
        clearToken();
        router.replace("/");
      });
  }, [audience, router]);

  const isStudent = audience === "student";
  // Under Subjects, one "Chapters" link per subject she is taught here (from her enrollments, never hard-coded).
  const taught = (me?.student?.enrollments ?? []).filter((e) => e.stage === "taught");
  const syllabusCodes = new Map(
    (streams.data ?? []).flatMap((st) => st.subjects).map((sub) => [sub.id, sub.syllabus_code ?? ""] as const),
  );
  const workspaces = (isStudent ? STUDENT_WORKSPACES : PARENT_WORKSPACES).map((ws) =>
    isStudent && ws.href === "/student/learn" && ws.subItems
      ? {
          ...ws,
          subItems: [
            ws.subItems[0],
            ...taught.map((e): SubItem => ({
              href: `/student/learn/subject/${e.subject_id}`,
              label: chaptersLabel(e.subject_name, syllabusCodes.get(e.subject_id) ?? ""),
            })),
            ...ws.subItems.slice(1),
          ],
        }
      : ws,
  );
  const activeWorkspace = workspaces.find((w) => w.match(pathname)) ?? null;
  const name = me?.user.display_name ?? "";
  const firstName = name.split(" ")[0] || (isStudent ? "Student" : "Parent");
  const initial = firstName.slice(0, 1).toUpperCase();

  // On mobile phones, show sub-items as a clean horizontal pill bar at the top of the workspace
  // (except inside a deep topic study page where the topic's own sticky bar takes over).
  const showMobileSubBar =
    Boolean(activeWorkspace?.subItems?.length) && !pathname.startsWith("/student/learn/topic/");

  return (
    <MeContext.Provider value={me}>
      <div className="flex min-h-screen w-full overflow-x-clip bg-[var(--color-ground)] text-[var(--color-ink)]">
        {/* ==================== DESKTOP KINETIC SIDEBAR ==================== */}
        <aside
          aria-label="Main"
          className="hidden md:flex sticky top-0 h-screen w-64 shrink-0 flex-col border-r border-[var(--color-line)] bg-[var(--color-rail)] px-3.5 py-4"
        >
          {/* Brand */}
          <div className="flex items-center gap-2.5 px-1 pb-3.5 border-b border-[var(--color-line)]">
            <div
              className="h-10 w-10 flex-none rounded-2xl text-white flex items-center justify-center text-lg font-black shadow-md"
              style={{ background: "linear-gradient(135deg, #5B4BFF, #EC4899)" }}
            >
              S
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[16px] font-black tracking-tight text-[var(--color-ink)]">Scholr</span>
                {isStudent && yearBadge(me?.student?.year_group) && (
                  <span className="rounded-md bg-[var(--color-brand-soft)] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[var(--color-brand)]">
                    {yearBadge(me?.student?.year_group)}
                  </span>
                )}
              </div>
              <div className="text-[11px] font-medium text-[var(--color-muted)] truncate">
                {isStudent ? "IGCSE · IIT Foundation" : "Parent view"}
              </div>
            </div>
          </div>

          {/* 5 Primary Workspaces with Accordion Sub-Menus (exact mockup proportions) */}
          <nav className="mt-3 flex-1 overflow-y-auto space-y-1 pr-0.5">
            {workspaces.map((ws) => {
              const active = activeWorkspace?.href === ws.href;
              const hasSub = Boolean(ws.subItems?.length);
              const isExpanded = hasSub && !collapsed.includes(ws.href);
              let lastGroup: string | undefined;

              return (
                <div key={ws.href}>
                  <div className="flex items-center gap-1">
                    <Link
                      href={ws.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-[38px] flex-1 min-w-0 items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-bold transition ${
                        active
                          ? "bg-[var(--color-brand)] text-white shadow-xs"
                          : "text-[var(--color-ink)] hover:bg-[var(--color-tile)]"
                      }`}
                    >
                      <span className="text-[15px] leading-none flex-none" aria-hidden="true">
                        {WORKSPACE_EMOJI[ws.href] ?? ""}
                      </span>
                      <span className="truncate">{ws.label}</span>
                    </Link>
                    {hasSub && (
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsed((cur) => (cur.includes(ws.href) ? cur.filter((h) => h !== ws.href) : [...cur, ws.href]))
                        }
                        aria-label={`Toggle ${ws.label} links`}
                        aria-expanded={isExpanded}
                        className="flex h-8 w-7 flex-none items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-tile)] cursor-pointer transition"
                      >
                        <span className={`text-[11px] transition-transform ${isExpanded ? "" : "-rotate-90"}`} aria-hidden="true">
                          ▾
                        </span>
                      </button>
                    )}
                  </div>

                  {hasSub && isExpanded && (
                    <div className="ml-5 pl-3 mt-1 space-y-0.5 border-l border-[var(--color-line)]">
                      {ws.subItems!.map((sub) => {
                        const subActive = sub.exact
                          ? pathname === sub.href
                          : pathname === sub.href || pathname.startsWith(`${sub.href}/`);
                        const showGroupHeading = sub.group && sub.group !== lastGroup;
                        lastGroup = sub.group;
                        return (
                          <div key={sub.href}>
                            {showGroupHeading && (
                              <div className="px-2 pt-1.5 pb-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                                {sub.group}
                              </div>
                            )}
                            <Link
                              href={sub.href}
                              title={sub.label}
                              className={`block truncate rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition ${
                                subActive
                                  ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)] font-bold"
                                  : "text-[var(--color-ink-2)] hover:bg-[var(--color-tile)]"
                              }`}
                            >
                              {sub.label}
                            </Link>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Sidebar footer: dev role switch, privacy links, and verified marking card */}
          <div className="mt-3 pt-2.5 border-t border-[var(--color-line)] space-y-2 shrink-0">
            {switchable && (
              <div
                className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--color-line)] bg-[var(--color-tile)] p-1"
                role="group"
                aria-label="View as"
              >
                {(
                  [
                    { role: "student", label: "Student", href: "/student" },
                    { role: "guardian", label: "Parent", href: "/parent" },
                  ] as { role: DevRole; label: string; href: string }[]
                ).map((option) => {
                  const active = isStudent === (option.role === "student");
                  return (
                    <button
                      key={option.role}
                      type="button"
                      aria-pressed={active}
                      onClick={async () => {
                        if (active) return;
                        try {
                          await devSignIn(option.role);
                          router.replace(option.href);
                        } catch {
                          setSwitchable(false);
                        }
                      }}
                      className={`rounded-lg py-1 text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? "bg-[var(--color-brand)] text-white"
                          : "text-[var(--color-ink-2)] hover:text-[var(--color-ink)]"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex items-center justify-between px-1.5 text-[11px] font-semibold text-[var(--color-muted)]">
              {isStudent && (
                <>
                  <Link href="/student/visibility" className="hover:underline truncate">
                    What my parents see
                  </Link>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <Link href="/consent" className="hover:underline">
                Privacy
              </Link>
            </div>
            <div className="soft-box rounded-2xl p-2.5 space-y-1">
              <div className="flex items-center justify-between gap-1 text-[11px] font-extrabold text-[var(--color-ink)]">
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 flex-none" aria-hidden="true" />
                  Verified Marking
                </span>
                <span className="font-mono text-[10px] text-[var(--color-brand)] whitespace-nowrap">SymPy + CIE</span>
              </div>
              <p className="text-[10.5px] leading-snug text-[var(--color-muted)]">
                Every lesson cites your books. Mastery comes only from marked answers.
              </p>
            </div>
          </div>
        </aside>

        {/* ==================== RIGHT CONTENT COLUMN ==================== */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Sticky Header — aligned cleanly with main stage */}
          <header className="sticky top-0 z-20 flex h-16 items-center border-b border-[var(--color-line)] bg-[var(--color-surface)] px-4 md:px-7">
            <div className="flex w-full max-w-[1360px] items-center gap-3">
              {/* Mobile Brand Monogram */}
              <Link
                href={isStudent ? "/student" : "/parent"}
                className="md:hidden h-9 w-9 flex-none rounded-xl text-white flex items-center justify-center font-black shadow-sm"
                style={{ background: "linear-gradient(135deg, #5B4BFF, #EC4899)" }}
                aria-label="Scholr home"
              >
                S
              </Link>

              {/* Student Search / Ask Bar */}
              {isStudent && me ? (
                <div className="flex-1 min-w-0">
                  <AskBox />
                </div>
              ) : (
                <div className="flex-1 min-w-0">
                  <span className="text-[15px] font-extrabold text-[var(--color-ink)] truncate block">
                    {activeWorkspace?.label ?? (isStudent ? "Scholr" : "Parent overview")}
                  </span>
                </div>
              )}

              <div className="ml-auto flex items-center gap-2 shrink-0">
                {/* Light / Dark switch */}
                <div
                  className="hidden sm:flex items-center gap-1 rounded-xl border border-[var(--color-line)] bg-[var(--color-tile)] p-1 text-[11.5px] font-bold"
                  role="group"
                  aria-label="Theme"
                >
                  {(["light", "dark"] as ThemeMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => mode !== theme && toggleTheme()}
                      aria-pressed={theme === mode}
                      className={`rounded-lg px-2.5 py-1 cursor-pointer transition whitespace-nowrap ${
                        theme === mode
                          ? "bg-[var(--color-brand)] text-white"
                          : "text-[var(--color-ink-2)] hover:bg-[var(--color-surface)]"
                      }`}
                    >
                      {mode === "light" ? "☀️ Light" : "🌙 Dark"}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-pressed={theme === "dark"}
                  aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                  className="sm:hidden flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--color-line)] bg-[var(--color-tile)] text-[var(--color-ink)] cursor-pointer"
                >
                  <Icon name={theme === "dark" ? "today" : "moon"} className="h-5 w-5" />
                </button>

                {/* Mobile Dev Role Switch */}
                {switchable && (
                  <button
                    type="button"
                    onClick={async () => {
                      const nextRole: DevRole = isStudent ? "guardian" : "student";
                      try {
                        await devSignIn(nextRole);
                        router.replace(nextRole === "student" ? "/student" : "/parent");
                      } catch {
                        setSwitchable(false);
                      }
                    }}
                    className="md:hidden rounded-xl border border-[var(--color-line)] bg-[var(--color-tile)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--color-ink)] cursor-pointer"
                  >
                    {isStudent ? "Parent" : "Student"}
                  </button>
                )}

                {/* Profile Pill */}
                <div className="hidden sm:flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl border border-[var(--color-line)] bg-[var(--color-tile)]">
                  <div
                    className="h-7 w-7 rounded-lg flex items-center justify-center font-mono font-extrabold text-xs text-white flex-none"
                    style={{ background: "linear-gradient(135deg, #10B981, #3B82F6)" }}
                    aria-hidden="true"
                  >
                    {initial}
                  </div>
                  <span className="text-xs font-bold text-[var(--color-ink)] whitespace-nowrap max-w-[120px] truncate">{firstName}</span>
                </div>
              </div>
            </div>
          </header>

          {/* Main Content Area — flush-aligned with top header (no wide left void) */}
          <main className="flex-1 w-full max-w-[1360px] px-4 py-5 md:px-7 md:py-7 pb-28 md:pb-10">
            {me && showMobileSubBar && activeWorkspace?.subItems && (
              <nav
                aria-label="Section links"
                className="md:hidden mb-5 -mx-1 flex items-center gap-1.5 overflow-x-auto border-b border-[var(--color-line)] px-1 pb-2.5"
              >
                {activeWorkspace.subItems.map((sub) => {
                  const subActive = sub.exact
                    ? pathname === sub.href
                    : pathname === sub.href || pathname.startsWith(`${sub.href}/`);
                  return (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      className={`flex-none rounded-xl px-3.5 py-2 text-[13.5px] font-bold transition ${
                        subActive
                          ? "bg-[var(--color-brand)] text-[var(--color-on-brand)]"
                          : "bg-[var(--color-tile)] text-[var(--color-ink-2)]"
                      }`}
                    >
                      {sub.label}
                    </Link>
                  );
                })}
              </nav>
            )}

            {me ? (
              children
            ) : (
              <div className="flex h-64 items-center justify-center">
                <div className="bento flex items-center gap-3.5 p-6">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brand)] font-mono text-base font-extrabold text-[var(--color-on-brand)] animate-pulse">
                    S
                  </div>
                  <div>
                    <div className="text-[15px] font-bold text-[var(--color-ink)]">Loading Scholr…</div>
                    <div className="text-[13px] text-[var(--color-muted)]">Getting your day ready</div>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* ==================== PHONE BOTTOM TAB BAR (BOTH STUDENT & PARENT) ==================== */}
      <nav
        aria-label="Main"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--color-line)] bg-[var(--color-surface)] px-2 pt-1.5 pb-4 flex justify-around"
      >
        {workspaces.map((ws) => {
          const active = activeWorkspace?.href === ws.href;
          return (
            <Link
              key={ws.href}
              href={ws.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 min-w-[60px] min-h-[48px] text-[12px] font-bold transition ${
                active ? "text-[var(--color-brand)]" : "text-[var(--color-muted)]"
              }`}
            >
              <Icon name={ws.icon} className="h-5 w-5" />
              <span>{ws.shortLabel ?? ws.label}</span>
            </Link>
          );
        })}
      </nav>
    </MeContext.Provider>
  );
}
