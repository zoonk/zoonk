"use client";

import { type PlanClass } from "@zoonk/core/schools/teaching/see-plan";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { CalendarDaysIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTimeName } from "./pick-time";
import { type PlanActions } from "./use-plan-actions";

/**
 * Has a lesson nobody wrote yet written, for the day beside it, which can be another. A class nobody gave a
 * timetable has no day of its own, so it asks for one.
 */
export function CreateLesson({
  actions: { busyWith, save, time },
  onPick,
  schoolClass: { times, today },
}: {
  actions: PlanActions;
  onPick: () => void;
  schoolClass: Pick<PlanClass, "times" | "today">;
}) {
  const t = useExtracted();
  const nameTime = useTimeName(today);

  return (
    times.length > 0 && (
      <div className="flex flex-wrap gap-2 max-sm:*:flex-1">
        {time && (
          <Button
            disabled={busyWith !== null || times.length < 2}
            onClick={onPick}
            size="lg"
            variant="outline"
          >
            <CalendarDaysIcon aria-hidden="true" data-icon="inline-start" />
            <span className="block first-letter:uppercase">{nameTime(time)}</span>
          </Button>
        )}
        {/* oxlint-disable-next-line zoonk/main-action-in-bar -- Under the topic it creates, one part of a page that goes on. */}
        <EnterButton
          busy={busyWith === "save"}
          disabled={busyWith !== null}
          onClick={() => (time ? save() : onPick())}
          size="lg"
        >
          {t({
            description:
              "[button] Has a lesson about a topic written, and puts it on the class's calendar.",
            message: "Create this lesson",
          })}
        </EnterButton>
      </div>
    )
  );
}
