import { type BuddyStatusResult } from "@zoonk/core/milestones/get-buddy-status";
import { type LearnBuddy } from "./use-buddy-name";

export type BuddyStatusView = Extract<BuddyStatusResult, { status: "ready" }>["buddy"];

export type BuddyGlassesProgress = BuddyStatusView["glasses"][number];

export function toLearnBuddy({
  buddy,
  status,
}: {
  buddy: BuddyStatusView["buddy"];
  status: BuddyStatusView;
}): LearnBuddy {
  return {
    ...buddy,
    beltColor: status.belt.color,
    energy: status.energy.current,
    studiedToday: status.energy.studiedToday,
  };
}
