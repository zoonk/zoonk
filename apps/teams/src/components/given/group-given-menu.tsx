"use client";

import { toBy } from "@/components/give/giving";
import { useChange } from "@/components/use-change";
import { changeDayAction } from "@/lib/actions/given-actions";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DaySheet, type GivenDay } from "./day-sheet";
import { GivenMenu } from "./given-menu";
import { useGivenRefusals } from "./use-given-refusals";
import { useStop } from "./use-stop";

/** What was given to a team or to everybody: its day for all of them, and taking it back from all of them. */
export function GroupGivenMenu({
  assignmentId,
  company,
  day,
  hasDay,
  title,
  today,
  whoeverJoins,
}: {
  assignmentId: string;
  company: string;
  day: GivenDay;
  hasDay: boolean;
  title: string;
  today: Date;
  whoeverJoins: boolean;
}) {
  const t = useExtracted();
  const refusals = useGivenRefusals();
  const stop = useStop({ assignmentId, company, title });
  const { change, pending } = useChange();
  const [isDating, setIsDating] = useState(false);

  return (
    <>
      <GivenMenu
        busy={stop.pending}
        onDay={hasDay ? () => setIsDating(true) : undefined}
        onTakeBack={stop.ask}
        title={title}
      />
      {isDating && (
        <DaySheet
          busy={pending}
          day={day}
          note={t({
            description: "Under a new day for something a whole team or company was given.",
            message: "Everyone who still has it gets the new day.",
          })}
          onClose={() => setIsDating(false)}
          onSave={(when) =>
            change(() => changeDayAction(company, { assignmentId, by: toBy(when) }), {
              onReady: () => setIsDating(false),
              refusals,
            })
          }
          title={title}
          today={today}
          withDaysIn={whoeverJoins}
        />
      )}
      {stop.dialog}
    </>
  );
}
