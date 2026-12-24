import { type ShownMonthItem } from "@zoonk/core/teams/path/month-contract";
import { type WorkState } from "@zoonk/core/teams/results/_utils/work-state";

export function toState({
  doneOn,
  startedOn,
}: Pick<ShownMonthItem, "doneOn" | "startedOn">): WorkState {
  if (doneOn) {
    return "done";
  }

  return startedOn ? "started" : "notYet";
}
