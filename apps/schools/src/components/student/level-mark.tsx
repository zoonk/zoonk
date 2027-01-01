import { type SkillLevel } from "@zoonk/core/schools/skills/skill-level";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What each level is called, for a screen reader and wherever it has no mark beside it. */
export function useLevelNames(): Record<SkillLevel, string> {
  const t = useExtracted();

  return {
    gettingThere: t({
      description: "[skill-level] A student got about half of the last questions on a skill right.",
      message: "Getting there",
    }),
    knows: t({
      description: "[skill-level] A student got most of the last questions on a skill right.",
      message: "Knows it",
    }),
    needsHand: t({
      description: "[skill-level] A student got most of the last questions on a skill wrong.",
      message: "Needs a hand",
    }),
  };
}

/** Where a student is with a skill: an empty amber ring, a half full one, or a check. */
export function LevelMark({ className, level }: { className?: string; level: SkillLevel }) {
  const names = useLevelNames();

  return (
    <span
      aria-label={names[level]}
      className={cn(
        "relative grid size-5 shrink-0 place-items-center overflow-hidden rounded-full forced-color-adjust-none",
        level === "needsHand" && "border-warning border-3",
        level === "gettingThere" && "bg-surface-3",
        level === "knows" && "bg-success text-background",
        className,
      )}
      role="img"
    >
      {level === "gettingThere" && (
        <span className="bg-success absolute inset-x-0 bottom-0 h-1/2" />
      )}
      {level === "knows" && <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={3} />}
    </span>
  );
}
