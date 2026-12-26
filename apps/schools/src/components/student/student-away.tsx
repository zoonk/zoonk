import { getSaidAway } from "@zoonk/core/schools/absences/get-absences";
import { SaidAway } from "../family/said-away";
import { TellAbsence } from "../family/tell-absence";

/** What a family says by phone about the days ahead, for whoever writes in the attendance of the whole school. */
export async function StudentAway({
  name,
  personId,
  startsOpen,
}: {
  name: string;
  personId: string;
  startsOpen: boolean;
}) {
  const answer = await getSaidAway({ personId });

  if (answer.status !== "ready") {
    return null;
  }

  const { days, here, today } = answer.data;

  return (
    <div className="flex flex-col items-start gap-4">
      <TellAbsence
        here={here}
        isStaff
        name={name}
        personId={personId}
        startsOpen={startsOpen}
        today={today}
      />
      {days.length > 0 && <SaidAway days={days} isStaff personId={personId} today={today} />}
    </div>
  );
}
