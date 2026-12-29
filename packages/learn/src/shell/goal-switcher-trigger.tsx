"use client";

import { type GoalNumber } from "@zoonk/core/plans/goal-number-contract";
import { DropdownMenuTrigger } from "@zoonk/ui/components/dropdown-menu";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { GoalRing } from "../_components/goal-ring";
import { useFormatProgressShare } from "../_utils/percent";
import { type GoalCompany, GoalCompanyName, GoalCountryName, GoalMark } from "./goal-mark";
import { type GoalKind } from "./goal-menu-row";

export type SwitcherGoal = {
  /** Null for the learner's own goal, and where every goal is the same company's. */
  company: GoalCompany | null;
  daysLeft: number | null;
  id: string;
  kind: GoalKind;
  languageFlag: string | null;
  /** How much of it is done, known for the goal the learner is on. */
  progress?: GoalNumber | null;
  status: "active" | "completed" | "paused";
  targetDateEstimated: boolean;
  targetLanguage: string | null;
  targetRegion: string | null;
  displayName: string;
};

/** The bar's trigger hangs 10px into the gutter like a highlighted row, so it may be that much wider than its slot. */
export const SWITCHER_TRIGGER_CLASS = {
  // The end's padding plus the chevron's blank side match the start's padding, so the fill is even by ink.
  bar: "hover:bg-muted aria-expanded:bg-muted data-held:bg-muted focus-visible:ring-ring/50 hit-area relative -ml-2.5 flex h-9 max-w-[calc(100%+0.625rem)] min-w-0 items-center gap-1 rounded-lg ps-2.5 pe-1.5 text-reading font-semibold outline-none focus-visible:ring-[3px]",
  sidebar:
    "hover:bg-muted/60 aria-expanded:bg-muted data-held:bg-muted focus-visible:ring-ring/50 hit-area relative flex h-8 w-full min-w-0 items-center gap-1 rounded-md ps-2 pe-0.5 text-compact font-semibold outline-none focus-visible:ring-[3px]",
} as const;

const TITLE_CLASS = {
  bar: "min-w-0 flex-1 truncate text-left",
  sidebar:
    "line-clamp-2 min-w-0 flex-1 text-left leading-4 tracking-tight text-balance wrap-anywhere",
} as const;

/** The number sits right after the name, and a long name gives way to it. */
const TITLE_BESIDE_CLASS = { bar: "flex-initial", sidebar: "flex-initial" } as const;

export type SwitcherPlacement = keyof typeof SWITCHER_TRIGGER_CLASS;

/** The goal's one number, as a ring and a percent: its lessons done, or its language level's. */
function GoalPercent({ progress: { level, value } }: { progress: GoalNumber }) {
  const t = useExtracted("goalSwitcher");
  const formatShare = useFormatProgressShare();
  const percent = formatShare(value);

  return (
    <span
      className="text-success-text ms-1.5 me-auto flex shrink-0 items-center gap-1 tabular-nums"
      data-slot="goal-percent"
    >
      <GoalRing share={value} size="key" />
      {level
        ? t({
            description:
              "Beside a language goal's name: how much of its current level is done, such as “A1 27%”.",
            message: "{level} {percent}",
            values: { level, percent },
          })
        : percent}
    </span>
  );
}

function CurrentGoalName({
  goal,
  placement,
}: {
  goal: SwitcherGoal;
  placement: SwitcherPlacement;
}) {
  const t = useExtracted("goalSwitcher");

  return (
    <>
      <span className={cn("flex shrink-0", placement === "bar" && "me-2")}>
        <GoalMark goal={goal} />
      </span>
      <span className={cn(TITLE_CLASS[placement], goal.progress && TITLE_BESIDE_CLASS[placement])}>
        {goal.displayName}
      </span>
      {goal.progress && <GoalPercent progress={goal.progress} />}
      {/* After the title, so the trigger's name starts with the words on screen. */}
      <GoalCountryName goal={goal} />
      <GoalCompanyName goal={goal} />
      <span className="sr-only">{t(", current goal. Switch goal")}</span>
    </>
  );
}

/** The menu's button: the goal the learner is on, or what its host shows in its place (`title`). */
export function SwitcherTrigger({
  busy,
  goal,
  placement,
  title,
  unselectedLabel,
}: {
  busy: boolean;
  goal: SwitcherGoal | undefined;
  placement: SwitcherPlacement;
  title?: React.ReactNode;
  unselectedLabel: string;
}) {
  return (
    <DropdownMenuTrigger
      aria-busy={busy}
      className={SWITCHER_TRIGGER_CLASS[placement]}
      title={goal?.displayName}
    >
      {goal && !title ? (
        <CurrentGoalName goal={goal} placement={placement} />
      ) : (
        <span className={TITLE_CLASS[placement]}>{title ?? unselectedLabel}</span>
      )}
      {title && <span className="sr-only">{`, ${unselectedLabel}`}</span>}
      <ChevronDownIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
    </DropdownMenuTrigger>
  );
}
