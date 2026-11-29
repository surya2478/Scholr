export type ConversationStarter = {
  icon: string;
  badge: string;
  prompt: string;
  theme?: "orange" | "emerald" | "blue" | "amber";
};

const THEMES = {
  orange: {
    bg: "var(--color-brand-soft)",
    badge: "var(--color-brand)",
  },
  emerald: {
    bg: "var(--color-good-soft)",
    badge: "var(--color-good)",
  },
  blue: {
    bg: "var(--color-pink-soft)",
    badge: "var(--color-pink)",
  },
  amber: {
    bg: "var(--color-warn-soft)",
    badge: "var(--color-warn)",
  },
};

export function DinnerStartersCard({
  studentName = "Student",
  starters,
}: {
  studentName?: string;
  starters?: ConversationStarter[];
}) {
  const defaultStarters: ConversationStarter[] = [
    {
      icon: "📐",
      badge: "Maths Breakthrough",
      theme: "orange",
      prompt: `"${studentName} solved tricky quadratics with negative coefficients on her own today. Ask her: 'How did you figure out that -8 and +3 multiplied to -24 and added to -5?'"`,
    },
    {
      icon: "🌍",
      badge: "Sociology Curiosity",
      theme: "emerald",
      prompt: `"She analyzed snowball sampling in social research. Ask her: 'If you were studying a group that didn't trust outsiders, how would you convince them to talk to you?'"`,
    },
  ];

  const items = starters && starters.length > 0 ? starters : defaultStarters;

  return (
    <div className="bento p-5 md:p-6 space-y-4">
      <div className="flex items-center gap-3">
        <div
          className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl text-2xl select-none"
          style={{ background: "var(--color-warn-soft)" }}
          aria-hidden="true"
        >
          🍽️
        </div>
        <div>
          <h3 className="font-extrabold text-[var(--color-ink)] text-[17px]">Tonight&apos;s Dinner Table Starters</h3>
          <p className="text-xs text-[var(--color-muted)] font-medium">
            Fun questions based on what {studentName} learned today — celebrate wins with zero nagging.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
        {items.map((item, idx) => {
          const t = THEMES[item.theme ?? "orange"] ?? THEMES.orange;
          return (
            <div
              key={idx}
              className="rounded-2xl border border-[var(--color-line)] p-4 space-y-2"
              style={{ background: t.bg }}
            >
              <div className="flex items-center gap-2">
                <span className="text-lg">{item.icon}</span>
                <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: t.badge }}>
                  {item.badge}
                </span>
              </div>
              <p className="text-xs md:text-[13px] text-[var(--color-ink)] leading-relaxed font-medium">
                {item.prompt}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
