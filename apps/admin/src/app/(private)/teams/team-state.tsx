import { StateMark, type StateTone } from "@/components/state-mark";
import { type TeamsCustomer } from "@zoonk/core/teams/staff/customer-row";
import { describeNeed, describeStage } from "./team-words";

const STAGE_TONES: Record<TeamsCustomer["stage"], StateTone> = {
  active: "going",
  asked: "unread",
  declined: "off",
  ended: "off",
  neverStarted: "off",
  none: "off",
  trial: "going",
  upcoming: "waiting",
};

/** What waits for us first. With nothing, how its plan is. */
export function TeamState({ needs: [first], stage }: Pick<TeamsCustomer, "needs" | "stage">) {
  return first ? (
    <StateMark state={first.kind} tone={first.kind === "asked" ? "unread" : "attention"}>
      {describeNeed(first)}
    </StateMark>
  ) : (
    <StateMark state={stage} tone={STAGE_TONES[stage]}>
      {describeStage(stage)}
    </StateMark>
  );
}
