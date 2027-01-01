import { getSaidAway } from "@zoonk/core/schools/absences/get-absences";
import { SaidAway } from "../family/said-away";
import { TellAbsence } from "../family/tell-absence";

/** Writes down what a family said by phone about the days ahead, for whoever keeps the whole school's attendance. */
export async function TellAway({
  name,
  personId,
  startsOpen,
}: {
  name: string;
  personId: string;
  startsOpen: boolean;
}) {
  const answer = await getSaidAway({ personId });

  return answer.status === "ready" ? (
    <TellAbsence
      here={answer.data.here}
      name={name}
      personId={personId}
      startsOpen={startsOpen}
      today={answer.data.today}
    />
  ) : null;
}

/** The days ahead somebody already said they won't come, or come later. */
export async function SaidAwayDays({ personId }: { personId: string }) {
  const answer = await getSaidAway({ personId });

  return answer.status === "ready" && answer.data.days.length > 0 ? (
    <SaidAway days={answer.data.days} isStaff personId={personId} today={answer.data.today} />
  ) : null;
}
