import { type WorkState } from "@zoonk/core/teams/results/_utils/work-state";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What each state is called on every page of whoever leads. */
export function useStateNames(): Record<WorkState, string> {
  const t = useExtracted();

  return {
    done: t({
      description:
        "[completion-status] Where somebody is in something they were given: they finished it.",
      id: "studyItemDone",
      message: "Done",
    }),
    notYet: t({
      description:
        "[goal-status] Where somebody is in something they were given: they haven't begun it.",
      id: "notYet",
      message: "Not yet",
    }),
    started: t({
      description: "Where somebody is in something they were given: they began it.",
      message: "Started",
    }),
  };
}

/** A round mark: full when it's done, a dot when it began, empty when it didn't. */
export function StateMark({ state }: { state: WorkState }) {
  const names = useStateNames();

  return (
    <span
      aria-label={names[state]}
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-full forced-color-adjust-none",
        state === "done" ? "bg-success text-background" : "ring-[1.5px] ring-inset",
        state === "started" && "ring-success",
        state === "notYet" && "ring-input",
      )}
      role="img"
    >
      {state === "done" && <CheckIcon aria-hidden="true" className="size-3 stroke-[3.5]" />}
      {state === "started" && <span className="bg-success size-2 rounded-full" />}
    </span>
  );
}
