"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use } from "react";
import { type GoalCompany, GoalCompanyName, GoalCountryName, GoalMark } from "./goal-mark";

export type SlotGoal = {
  company: GoalCompany | null;
  displayName: string;
  id: string;
  languageFlag: string | null;
  targetLanguage: string | null;
  targetRegion: string | null;
};

const SLOT_CLASS = "bg-muted grid size-14 place-items-center rounded-2xl";
const SLOT_MARK_CLASS = "h-auto w-6 bg-transparent text-lg ring-0";

/** The goals that fill the learner's slots, for a gate deep in a flow; null until they're read. */
const HeldGoalsContext = createContext<SlotGoal[] | null>(null);

export const HeldGoalsProvider = HeldGoalsContext.Provider;

export function useHeldGoals(): SlotGoal[] | null {
  return use(HeldGoalsContext);
}

function GoalSlot({
  children,
  dashed = false,
  label,
}: {
  children: React.ReactNode;
  dashed?: boolean;
  label: React.ReactNode;
}) {
  return (
    <li className="flex min-w-0 flex-col items-center gap-2">
      <span
        className={cn(
          SLOT_CLASS,
          dashed && "border-muted-foreground/50 border-2 border-dashed bg-transparent",
        )}
      >
        {children}
      </span>
      {label && (
        <span
          className={cn(
            "line-clamp-2 max-w-full text-center text-sm text-balance wrap-break-word",
            dashed ? "font-medium" : "text-muted-foreground",
          )}
        >
          {label}
        </span>
      )}
    </li>
  );
}

/**
 * The learner's goals fill every slot they study at once, and what they tried to start is the dashed
 * one that doesn't fit: `waiting.name` gives it its letter over its label, a new goal with no name
 * yet a plus, which says it alone.
 */
export function GoalSlots({
  goals,
  waiting,
}: {
  /** Null until they're read: the row keeps a tile's, its gap's and two lines' room meanwhile. */
  goals: SlotGoal[] | null;
  waiting: { label: string; name?: string };
}) {
  const t = useExtracted("goalSwitcher");

  if (!goals) {
    return <div className="min-h-26" />;
  }

  return (
    <ul
      aria-label={t("Your goals")}
      className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-3"
    >
      {goals.map((goal) => (
        <GoalSlot
          key={goal.id}
          label={
            <>
              {goal.displayName}
              <GoalCountryName goal={goal} />
              <GoalCompanyName goal={goal} />
            </>
          }
        >
          <GoalMark className={goal.company ? "size-8" : SLOT_MARK_CLASS} goal={goal} />
        </GoalSlot>
      ))}

      <GoalSlot dashed label={waiting.name ? waiting.label : null}>
        {waiting.name ? (
          <GoalMark
            className={SLOT_MARK_CLASS}
            goal={{ displayName: waiting.name, languageFlag: null }}
          />
        ) : (
          <PlusIcon
            aria-label={waiting.label}
            className="text-muted-foreground size-6"
            role="img"
          />
        )}
      </GoalSlot>
    </ul>
  );
}
