import { type ShownMonthItem } from "@zoonk/core/teams/path/month-contract";
import { type WorkState } from "@zoonk/core/teams/results/_utils/work-state";

/** Where somebody is in one thing of a first month, the same for them and for whoever leads them. */
export function toState({
  doneOn,
  startedOn,
}: Pick<ShownMonthItem, "doneOn" | "startedOn">): WorkState {
  if (doneOn) {
    return "done";
  }

  return startedOn ? "started" : "notYet";
}
