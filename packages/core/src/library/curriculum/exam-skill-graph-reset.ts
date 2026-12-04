import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { isUuid } from "@zoonk/utils/uuid";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { lockPlanBlueprintWrite, writePlanInputs } from "../_utils/plan-input-write";

export async function resetExamSkillGraphForAdmin({
  approval,
  examBlueprintId,
}: {
  approval?: PasskeyAssertion;
  examBlueprintId: string;
}): Promise<StaffWriteHold | { status: "forbidden" | "notFound" | "reset" | "unauthorized" }> {
  const gate = await approveStaffWrite({
    approval,
    write: { examBlueprintId, kind: "resetExamSkillGraph" },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!isUuid(examBlueprintId)) {
    return { status: "notFound" };
  }

  const { count } = await writePlanInputs(async (tx) => {
    await lockPlanBlueprintWrite(tx, examBlueprintId);
    return tx.examSkillGraph.deleteMany({ where: { examBlueprintId } });
  });

  return { status: count > 0 ? "reset" : "notFound" };
}
