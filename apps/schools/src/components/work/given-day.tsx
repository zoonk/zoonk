"use client";

import { useChange } from "@/lib/use-change";
import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { DueField, useSayDue } from "./due-field";
import { changeDueDayAction } from "./work-actions";

/** When it's due, which whoever gives this class its work can still change. */
export function GivenDay({
  given: { days, dueOn, id, today },
}: {
  given: Pick<NamedAssignment, "days" | "dueOn" | "id" | "today">;
}) {
  const t = useExtracted();
  const sayDue = useSayDue();
  const [shown, show] = useOptimistic(dueOn);

  const { change } = useChange({
    dayPassed: t("That day has passed. Pick another."),
    yearClosed: t("This can’t be changed anymore."),
  });

  if (!days) {
    return dueOn && sayDue({ dueOn, today });
  }

  return (
    <DueField
      className="w-fit whitespace-nowrap max-[20rem]:whitespace-normal"
      dueOn={shown}
      given={{ ...days, today }}
      onPick={(day) =>
        change(() => changeDueDayAction({ assignmentId: id, dueOn: day }), {
          show: () => show(day),
        })
      }
    />
  );
}
