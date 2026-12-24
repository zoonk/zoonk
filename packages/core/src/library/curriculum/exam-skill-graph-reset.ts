import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";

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

  const count = await prisma.transaction(async (tx) => {
    await lockSourceBlueprint(tx, examBlueprintId);
    return tx.orm.public.ExamSkillGraph.where({ examBlueprintId }).deleteAndCount();
  });

  return { status: count > 0 ? "reset" : "notFound" };
}
