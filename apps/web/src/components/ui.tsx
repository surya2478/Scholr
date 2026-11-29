import Link from "next/link";
import { Icon } from "./icons";

const CARD_TONES = {
  default: "bento",
  orange: "bento",
  emerald: "bento",
  blue: "bento",
  amber: "bento",
  purple: "bento",
} as const;

export function Card({
  title,
  subtitle,
  action,
  tone = "default",
  children,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  action?: { href: string; label: string };
  tone?: keyof typeof CARD_TONES;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`p-5 md:p-6 flex flex-col gap-4 ${CARD_TONES[tone]} ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-line)] pb-3.5">
          <div className="flex flex-col gap-0.5">
            {title && (
              <h2 className="text-[17px] md:text-[19px] font-extrabold text-[var(--color-ink)] tracking-tight">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-[13.5px] text-[var(--color-muted)] font-medium leading-snug">{subtitle}</p>
            )}
          </div>
          {action && (
            <Link
              href={action.href}
              className="ml-auto inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--color-brand)] hover:underline"
            >
              <span>{action.label}</span>
              <Icon name="arrow" className="h-4 w-4" />
            </Link>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: string;
}) {
  return (
    <div className="flex min-h-[86px] flex-col justify-center gap-1 rounded-2xl bg-[var(--color-tile)] border border-[var(--color-line)] p-4">
      <span className="text-[13px] font-semibold text-[var(--color-muted)]">{label}</span>
      <span className="font-mono text-[24px] font-bold text-[var(--color-ink)] leading-tight">{value}</span>
      {hint && <span className="text-[12.5px] text-[var(--color-muted)] font-medium">{hint}</span>}
    </div>
  );
}

const TONES = {
  good: "bg-[var(--color-good-soft)] text-[var(--color-good)] border-transparent",
  warn: "bg-[var(--color-warn-soft)] text-[var(--color-warn)] border-transparent",
  brand: "bg-[var(--color-brand-soft)] text-[var(--color-brand)] border-transparent",
  pink: "bg-[var(--color-pink-soft)] text-[var(--color-pink)] border-transparent",
  alert: "bg-[var(--color-alert-soft)] text-[var(--color-alert)] border-transparent",
  neutral: "bg-[var(--color-tile)] text-[var(--color-ink-2)] border-[var(--color-line)]",
} as const;

export function Chip({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) {
  return <span className={`chip ${TONES[tone]}`}>{children}</span>;
}

export function LevelBar({ level }: { level: number }) {
  return (
    <div className="flex w-28 gap-1 items-center" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <div
          key={n}
          className="h-2.5 flex-1 rounded-full transition-all"
          style={{
            background: n <= level ? "var(--color-good)" : "var(--color-tile)",
            border: n <= level ? "none" : "1px solid var(--color-line)",
          }}
        />
      ))}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-[var(--color-line)] bg-[var(--color-tile)] px-5 py-7 text-center">
      <p className="text-[15px] font-medium text-[var(--color-muted)]">{children}</p>
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div className="rounded-2xl border border-[var(--color-alert)]/30 bg-[var(--color-alert-soft)] p-4 text-[14.5px] text-[var(--color-alert)] flex items-start gap-2.5">
      <Icon name="mistakes" className="h-5 w-5 mt-0.5" />
      <div className="flex-1 font-semibold">{message}</div>
    </div>
  );
}

export function Button({
  children,
  variant = "primary",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "emerald";
}) {
  const styles = {
    primary: "btn-tactile disabled:opacity-50",
    secondary:
      "bg-[var(--color-tile)] border border-[var(--color-line)] text-[var(--color-ink)] hover:opacity-90 disabled:opacity-50",
    ghost: "text-[var(--color-brand)] hover:bg-[var(--color-brand-soft)] disabled:opacity-50",
    emerald: "btn-tactile-mint disabled:opacity-50",
  }[variant];
  return (
    <button
      {...props}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] px-[18px] text-[14.5px] font-bold transition-all cursor-pointer select-none ${styles} ${props.className ?? ""}`}
    >
      {children}
    </button>
  );
}
