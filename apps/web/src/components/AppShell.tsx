"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { api, type Me } from "@/lib/api";
import { localSignInEnabled } from "@/lib/auth";
import { devSignIn, type DevRole } from "@/lib/devAuth";
import { clearToken, getToken } from "@/lib/session";
import { AskBox } from "./AskBox";
import { Icon, type IconName } from "./icons";

const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext);

type ThemeMode = "light" | "dark";
const THEME_STORAGE_KEY = "scholr:theme-mode:v1";

type NavItem = { href: string; label: string; icon: IconName; badge?: string };
type NavGroup = { section?: string; items: NavItem[] };

// Student sidebar follows docs/GO-LIVE-ENGAGEMENT.md §5.1: five primary workspaces
// (Today · Subjects · Practice · Tutor · Progress), with IIT, past papers, mocks, homework,
// notebooks and mistakes reachable inside those workspaces as sub-tabs.
const STUDENT_NAV: NavGroup[] = [
  {
    items: [
      { href: "/student", label: "Today", icon: "home" },
      { href: "/student/learn", label: "Subjects", icon: "learn" },
      { href: "/student/practice/daily", label: "Practice", icon: "practice" },
      { href: "/student/tutor", label: "Tutor", icon: "tutor" },
      { href: "/student/progress", label: "Progress", icon: "progress" },
    ],
  },
];

type SubTab = { href: string; label: string; exact?: boolean };

const STUDENT_SUBTABS: { parent: string; match: (p: string) => boolean; tabs: SubTab[] }[] = [
  {
    parent: "/student/learn",
    match: (p) => p === "/student/learn" || p.startsWith("/student/iit"),
    tabs: [
      { href: "/student/learn", label: "All subjects", exact: true },
      { href: "/student/iit", label: "IIT classes" },
    ],
  },
  {
    parent: "/student/practice/daily",
    match: (p) =>
      p.startsWith("/student/practice") ||
      p.startsWith("/student/homework") ||
      p.startsWith("/student/notebooks") ||
      p.startsWith("/student/papers") ||
      p.startsWith("/student/examinations") ||
      p.startsWith("/student/tests"),
    tabs: [
      { href: "/student/practice/daily", label: "Today's set", exact: true },
      { href: "/student/practice", label: "Question bank", exact: true },
      { href: "/student/papers", label: "Past papers" },
      { href: "/student/examinations", label: "Mock exams" },
      { href: "/student/tests", label: "Tests" },
      { href: "/student/homework", label: "Homework" },
      { href: "/student/notebooks", label: "Notebooks" },
    ],
  },
  {
    parent: "/student/progress",
    match: (p) => p.startsWith("/student/progress") || p.startsWith("/student/mistakes"),
    tabs: [
      { href: "/student/progress", label: "My progress", exact: true },
      { href: "/student/mistakes", label: "My mistakes" },
    ],
  },
];

const PARENT_NAV: NavGroup[] = [
  { items: [{ href: "/parent", label: "Executive Overview", icon: "home" }] },
  {
    section: "Progress",
    items: [
      { href: "/parent/summary", label: "Monthly Analytics", icon: "progress" },
      { href: "/parent/review", label: "Mark Verification", icon: "check" },
      { href: "/parent/examinations", label: "Mock Examinations", icon: "tests" },
      { href: "/parent/tests", label: "Test Series & Study", icon: "tests" },
      { href: "/parent/schedule", label: "Timetable & Rhythm", icon: "schedule" },
      { href: "/parent/iit", label: "IIT Foundation Standing", icon: "external" },
      { href: "/parent/notes", label: "Learning Notes", icon: "notes" },
    ],
  },
  {
    section: "Safety",
    items: [
      { href: "/parent/safety", label: "Safety", icon: "shield" },
      { href: "/consent", label: "Privacy", icon: "privacy" },
    ],
  },
];

function Logo({ portal, isStudent }: { portal: string; isStudent: boolean }) {
  return (
    <div className="flex items-center gap-3 px-2 py-1.5">
      <div className="h-10 w-10 flex-none rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-emerald-400 flex items-center justify-center text-white shadow-md shadow-blue-600/25 font-mono text-lg font-extrabold">
        S
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-base font-extrabold tracking-tight text-white">
            SCHOLR
          </span>
          <span className="inline-block px-1.5 py-0.5 font-mono text-[10px] font-bold rounded bg-blue-500/20 text-blue-300 border border-blue-400/30">
            {isStudent ? "Y10" : "PARENT"}
          </span>
        </div>
        <div className="text-[11px] text-slate-400 font-medium truncate">
          {portal}
        </div>
      </div>
    </div>
  );
}

export function AppShell({ audience, children }: { audience: "student" | "parent"; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [open, setOpen] = useState(false);
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [switchable, setSwitchable] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>("light");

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

  function selectTheme(next: ThemeMode) {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }

  // The Student/Parent switch opens a seeded account, which exists in development mode only.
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

  const nav = audience === "student" ? STUDENT_NAV : PARENT_NAV;
  const isStudent = audience === "student";
  const activeSubtabGroup = isStudent ? STUDENT_SUBTABS.find((g) => g.match(pathname)) ?? null : null;
  const activeHref =
    activeSubtabGroup?.parent ??
    nav
      .flatMap((g) => g.items.map((i) => i.href))
      .filter((href) => href === pathname || (href !== `/${audience}` && pathname.startsWith(`${href}/`)))
      .sort((a, b) => b.length - a.length)[0];
  const name = me?.user.display_name ?? "";

  const topShortcuts = isStudent
    ? [
        { href: "/student", label: "Today", icon: "◫" },
        { href: "/student/learn", label: "Subjects", icon: "📖" },
        { href: "/student/practice/daily", label: "Practice", icon: "✍️" },
        { href: "/student/tutor", label: "Tutor", icon: "⚡" },
        { href: "/student/progress", label: "Progress", icon: "📈" },
      ]
    : [
        { href: "/parent", label: "Overview", icon: "◫" },
        { href: "/parent/summary", label: "Monthly", icon: "📈" },
        { href: "/parent/review", label: "Verify Marks", icon: "✓" },
        { href: "/parent/schedule", label: "Timetable", icon: "🕒" },
        { href: "/parent/safety", label: "Safety", icon: "🛡️" },
      ];

  return (
    <MeContext.Provider value={me}>
      <div className="flex min-h-screen bg-[var(--color-ground)] text-[var(--color-ink)]">
        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-slate-800/80 bg-[#0B1528] text-slate-100 p-4 transition-transform md:static md:translate-x-0 ${
            open ? "translate-x-0 shadow-2xl" : "-translate-x-full"
          }`}
        >
          <Logo
            portal={isStudent ? "IGCSE and IIT Foundation" : "Parent view"}
            isStudent={isStudent}
          />

          <nav className="mt-5 flex flex-1 flex-col gap-1 overflow-y-auto pr-1">
            {nav.map((group) => (
              <div key={group.section ?? "top"} className="flex flex-col gap-1">
                {group.section && (
                  <div className="mt-4 px-3 font-mono text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                    {group.section}
                  </div>
                )}
                {group.items.map((item) => {
                  const active = item.href === activeHref;
                  const subGroup = isStudent ? STUDENT_SUBTABS.find((g) => g.parent === item.href) : undefined;
                  const isExpanded = Boolean(subGroup && (active || expandedGroup === item.href));
                  return (
                    <div key={item.href} className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-1">
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          className={`flex h-9.5 flex-1 min-w-0 items-center justify-between gap-2.5 rounded-xl px-3 text-xs font-semibold transition-all ${
                            active
                              ? "bg-blue-600 text-white shadow-md shadow-blue-600/25 font-bold"
                              : "text-slate-300 hover:text-white hover:bg-white/5"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              name={item.icon}
                              className={`h-[17px] w-[17px] shrink-0 ${active ? "text-white" : "text-blue-400/80"}`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge && (
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                                active
                                  ? "bg-blue-800 text-blue-100"
                                  : "bg-emerald-500/15 text-emerald-300 border border-emerald-400/25"
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </Link>
                        {subGroup && (
                          <button
                            type="button"
                            onClick={() => setExpandedGroup((cur) => (cur === item.href ? null : item.href))}
                            aria-label={`Toggle ${item.label} submenu`}
                            aria-expanded={isExpanded}
                            className="flex h-8 w-7 flex-none items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition cursor-pointer text-[11px]"
                          >
                            {isExpanded ? "▾" : "▸"}
                          </button>
                        )}
                      </div>
                      {subGroup && isExpanded && (
                        <div className="ml-5 flex flex-col gap-0.5 border-l border-slate-700/80 pl-2.5 py-1">
                          {subGroup.tabs.map((sub) => {
                            const subActive = sub.exact
                              ? pathname === sub.href
                              : pathname === sub.href || pathname.startsWith(`${sub.href}/`);
                            return (
                              <Link
                                key={sub.href}
                                href={sub.href}
                                onClick={() => setOpen(false)}
                                className={`rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition ${
                                  subActive
                                    ? "bg-white/10 text-white font-bold"
                                    : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                                }`}
                              >
                                {sub.label}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Bottom status card & privacy footer */}
          <div className="mt-auto pt-3 space-y-2.5">
            {isStudent && (
              <div className="flex items-center justify-between gap-2 px-2 text-[11px] font-semibold text-slate-400">
                <Link
                  href="/student/visibility"
                  onClick={() => setOpen(false)}
                  className="hover:text-white transition truncate"
                >
                  What my parents see
                </Link>
                <span>·</span>
                <Link href="/consent" onClick={() => setOpen(false)} className="hover:text-white transition">
                  Privacy
                </Link>
              </div>
            )}
            <div className="rounded-2xl border border-blue-500/25 bg-gradient-to-br from-blue-950/90 via-slate-900 to-indigo-950/90 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{isStudent ? "Dual-Engine Verified" : "Guardian Co-Pilot"}</span>
                </span>
                <span className="font-mono text-[10px] font-bold text-blue-300">
                  {isStudent ? "v6.0" : "LIVE"}
                </span>
              </div>
              <p className="text-[10.5px] text-slate-300 leading-relaxed">
                {isStudent
                  ? "Cambridge 0495 / 0580 / 0625 Mark Schemes + SymPy Symbolic Verification"
                  : "Progress counted from marked answers, never from reading alone"}
              </p>
            </div>
          </div>
        </aside>

        {open && (
          <button
            aria-label="Close menu"
            className="fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-xs md:hidden"
            onClick={() => setOpen(false)}
          />
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Sticky Command Bar */}
          <header
            className={`sticky top-0 z-30 flex h-15 items-center gap-3 border-b px-4 md:px-6 backdrop-blur-md transition-colors ${
              theme === "dark"
                ? "border-slate-800 bg-[#090D16]/90"
                : "border-slate-200/90 bg-white/95 shadow-2xs"
            }`}
          >
            <button
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-slate-100 text-slate-800 font-bold md:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open navigation menu"
            >
              ☰
            </button>

            {/* Quick Navigation Chips on desktop */}
            <div className="hidden xl:flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 text-xs font-semibold">
              {topShortcuts.map((chip) => {
                const active = chip.href === activeHref;
                return (
                  <Link
                    key={chip.href}
                    href={chip.href}
                    className={`px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                      active
                        ? "bg-blue-600 text-white shadow-2xs font-bold"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/80"
                    }`}
                  >
                    <span className="text-xs">{chip.icon}</span>
                    <span>{chip.label}</span>
                  </Link>
                );
              })}
            </div>

            {/* Student Search / Master Router Ask Bar */}
            {isStudent && me && (
              <div className="hidden flex-1 max-w-xs md:block">
                <AskBox />
              </div>
            )}

            <div className="ml-auto flex items-center gap-2.5">
              {/* Theme switcher: light or dark */}
              <div
                className="flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 text-[11px] font-bold"
                role="group"
                aria-label="Visual theme"
              >
                <button
                  type="button"
                  onClick={() => selectTheme("light")}
                  className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                    theme === "light"
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                  title="Light theme"
                >
                  ☀️ Light
                </button>
                <button
                  type="button"
                  onClick={() => selectTheme("dark")}
                  className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                    theme === "dark"
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                  title="Dark theme"
                >
                  🌙 Dark
                </button>
              </div>

              {/* User Avatar & Name */}
              <div className="hidden sm:flex items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50 pl-1.5 pr-3 py-1">
                <div className="h-7 w-7 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white font-mono font-bold text-xs shadow-inner">
                  {isStudent ? "Y10" : "GD"}
                </div>
                <div className="text-left">
                  <div className="text-xs font-bold text-slate-900 leading-tight truncate max-w-[115px]">
                    {name || (isStudent ? "Student" : "Guardian")}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 font-semibold leading-none">
                    {isStudent ? (me?.student?.year_group ?? "Year 10") : "Guardian"}
                  </div>
                </div>
              </div>

              {!switchable && (
                <button
                  onClick={() => {
                    clearToken();
                    router.replace("/sign-in");
                  }}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-600 transition-all hover:text-slate-900 cursor-pointer"
                >
                  Sign out
                </button>
              )}

              {/* Role Switcher */}
              {switchable && (
                <div
                  className="flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1"
                  role="group"
                  aria-label="View as"
                >
                  {(
                    [
                      { role: "student", label: "Student", href: "/student" },
                      { role: "guardian", label: "Guardian", href: "/parent" },
                    ] as { role: DevRole; label: string; href: string }[]
                  ).map((option) => {
                    const active = (audience === "student") === (option.role === "student");
                    return (
                      <button
                        key={option.role}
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
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                          active
                            ? "bg-slate-900 text-white shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </header>

          {/* Main Content Area */}
          <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">
            {me && activeSubtabGroup && (
              <nav
                aria-label="Workspace sections"
                className="mb-5 -mx-1 flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 px-1 pb-2.5"
              >
                {activeSubtabGroup.tabs.map((t) => {
                  const isActive = t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`);
                  return (
                    <Link
                      key={t.href}
                      href={t.href}
                      className={`flex-none rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                        isActive
                          ? "bg-slate-900 text-white shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900"
                      }`}
                    >
                      {t.label}
                    </Link>
                  );
                })}
              </nav>
            )}
            {me ? (
              children
            ) : (
              <div className="flex h-64 items-center justify-center">
                <div className="flex items-center gap-3.5 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 font-mono text-base font-extrabold text-white animate-pulse">
                    S
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900">Loading Scholr…</div>
                    <div className="text-xs text-slate-500">Getting your day ready</div>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </MeContext.Provider>
  );
}
