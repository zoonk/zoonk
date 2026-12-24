import { cn } from "@zoonk/ui/lib/utils";

/** More than this take narrower cells, so a name keeps its room on a phone. */
const MOST_WIDE = 8;

export type SkillState = "empty" | "full" | "half";

/** A unit's skills for one student: full, half or empty, so nothing depends on color. */
export function SkillCells({ label, states }: { label: string; states: readonly SkillState[] }) {
  return (
    <span className="flex shrink-0 items-center gap-0.5 self-center" data-slot="skill-cells">
      <span className="sr-only">{label}</span>
      {states.map((state, index) => (
        <span
          aria-hidden="true"
          className={cn(
            "bg-surface-3 rounded-meter flex h-4 items-end overflow-hidden forced-color-adjust-none",
            states.length > MOST_WIDE ? "w-2 sm:w-5" : "w-3.5 sm:w-7",
          )}
          // oxlint-disable-next-line react/no-array-index-key -- Each cell is its skill's place in the unit.
          key={index}
        >
          <span
            className={cn(
              "bg-success w-full",
              state === "full" && "h-full",
              state === "half" && "h-1/2",
              state === "empty" && "h-0",
            )}
          />
        </span>
      ))}
    </span>
  );
}
