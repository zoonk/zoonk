import { CourseArt } from "@zoonk/learn/_components/course-cover";
import { type Ground } from "@zoonk/learn/_components/ground";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { SectionLabel } from "./specimen-page";

const OURS: readonly { ground: Ground; name: string }[] = [
  { ground: "neutral", name: "Neutral" },
  { ground: "learn", name: "Learn’s blue" },
  { ground: "conversation", name: "A conversation" },
  { ground: "attention", name: "Needs a person" },
];

const COMPANIES = {
  "Turned neutral": ["#f59e0b", "#f97316", "#facc15", "#dc2626", "#ec4899", "#6b7280", "#000000"],
  "Worn as a wash": [
    "#1f6b52",
    "#0b1f4b",
    "#2563eb",
    "#7c3aed",
    "#c026d3",
    "#84cc16",
    "#06b6d4",
    "#cfe4ff",
  ],
} as const;

const GRID_CLASS = "grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6";

export function GroundSpecimen() {
  return (
    <div className="flex flex-col gap-8 p-6">
      <section className="flex flex-col gap-4">
        <SectionLabel>Ours</SectionLabel>
        <div className={GRID_CLASS}>
          {OURS.map(({ ground, name }) => (
            <div className="flex flex-col gap-2 text-xs" key={name}>
              <CourseArt ground={ground} picture={getSticker("headphones")} />
              {name}
            </div>
          ))}
        </div>
      </section>

      {Object.entries(COMPANIES).map(([name, colors]) => (
        <section className="flex flex-col gap-4" key={name}>
          <SectionLabel>{name}</SectionLabel>
          <div className={GRID_CLASS}>
            {colors.map((company) => (
              <div className="flex flex-col gap-2 font-mono text-xs" key={company}>
                <CourseArt ground={{ company }} picture={getSticker("receipt")} />
                <span className="flex items-center gap-2">
                  <span className="size-3 rounded-full" style={{ background: company }} />
                  {company}
                </span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
