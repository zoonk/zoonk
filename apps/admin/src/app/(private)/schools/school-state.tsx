import { StateMark, type StateTone } from "@/components/state-mark";
import { type CustomerNeed, type SchoolCustomer } from "@zoonk/core/schools/staff/customer-row";
import { describeNeed, describeStage } from "./school-words";

const STAGE_TONES: Record<SchoolCustomer["stage"], StateTone> = {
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
export function SchoolState({
  needs: [first],
  stage,
}: {
  needs: readonly CustomerNeed[];
  stage: SchoolCustomer["stage"];
}) {
  if (!first) {
    return (
      <StateMark state={stage} tone={STAGE_TONES[stage]}>
        {describeStage(stage)}
      </StateMark>
    );
  }

  return (
    <StateMark
      state={first.kind}
      tone={first.kind === "asked" || first.kind === "confirm" ? "unread" : "attention"}
    >
      {describeNeed(first)}
    </StateMark>
  );
}
