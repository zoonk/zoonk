import { type DayStep } from "../session/session-types";

export function isFinished(block: Pick<DayStep, "status">): boolean {
  return block.status === "completed" || block.status === "skipped";
}
