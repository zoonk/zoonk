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

/** Somebody wrote to us, against what we noticed ourselves. */
const ASKED: ReadonlySet<CustomerNeed["kind"]> = new Set(["asked", "confirm", "letIn", "wantsIn"]);

/** What waits for us first. With nothing, how its plan is. */
export function SchoolState({
  needs: [first],
  stage,
  timeZone,
}: {
  needs: readonly CustomerNeed[];
  stage: SchoolCustomer["stage"];
  timeZone: string;
}) {
  if (!first) {
    return (
      <StateMark state={stage} tone={STAGE_TONES[stage]}>
        {describeStage(stage)}
      </StateMark>
    );
  }

  return (
    <StateMark state={first.kind} tone={ASKED.has(first.kind) ? "unread" : "attention"}>
      {describeNeed(first, { timeZone })}
    </StateMark>
  );
}
