"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, api, type Me } from "@/lib/api";
import { devSignIn } from "@/lib/devAuth";
import { clearToken, getToken } from "@/lib/session";

// Where the app opens. With AUTH_MODE=local (docs/STUDENT-APP.md D7) that is the sign-in page; in development
// mode the seeded household account is opened straight away and the Student/Parent switch changes account.
export default function Entry() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const go = (me: Me) => {
      if (cancelled) return;
      const home =
        me.user.role === "student" ? "/student" : me.user.role === "admin" ? "/admin/registrations" : "/parent";
      router.replace(home);
    };
    (async () => {
      try {
        go(getToken() ? await api<Me>("/me") : await devSignIn("student"));
      } catch {
        clearToken();
        try {
          go(await devSignIn("student"));
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) router.replace("/sign-in");
          else if (!cancelled) setFailed(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center px-4 bg-[var(--color-ground)] text-[var(--color-ink)]">
      <div className="bento flex w-full max-w-md flex-col items-center gap-5 p-8 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-brand)] text-white shadow-sm font-mono text-2xl font-extrabold animate-pulse">
          S
        </div>

        <div>
          <h1 className="text-[24px] font-extrabold tracking-tight text-[var(--color-ink)]">
            Scholr
          </h1>
          <p className="mt-1 text-[14px] font-medium text-[var(--color-muted)]">
            Cambridge IGCSE &amp; IIT Foundation study
          </p>
        </div>

        {failed ? (
          <div className="flex flex-col gap-2 rounded-2xl border border-[var(--color-alert)]/30 bg-[var(--color-alert-soft)] p-4 text-[13.5px] text-[var(--color-alert)]">
            <span className="font-bold text-[15px]">Development API Required</span>
            <p>
              The API service needs to be running on port 8000 to initialise your session.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 pt-2">
            <div className="h-2 w-36 overflow-hidden rounded-full bg-[var(--color-tile)]">
              <div className="h-full w-full bg-[var(--color-brand)] animate-[pulse_1.2s_ease-in-out_infinite]" />
            </div>
            <p className="text-[13.5px] font-semibold text-[var(--color-muted)]">Opening your study space…</p>
          </div>
        )}
      </div>
    </main>
  );
}
