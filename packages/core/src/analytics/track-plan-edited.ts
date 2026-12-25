import "server-only";
import { after } from "next/server";
import { trackLearnerEvents } from "./track-learner-event";

export function trackPlanEdited({
  changeKind,
  goalId,
  userId,
}: {
  changeKind: string;
  goalId: string;
  userId: string;
}): void {
  after(() =>
    trackLearnerEvents({
      events: [{ name: "Plan Edited", properties: { change_kind: changeKind } }],
      goalId,
      userId,
    }),
  );
}
