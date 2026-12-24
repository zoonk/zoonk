import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { and, countRows, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { type FreshnessTarget } from "./check-freshness";

export type FreshnessCommand = "checkNow" | "readAgain" | "stop";

export type FreshnessCommandAccess =
  | StaffWriteHold
  | { status: "forbidden" | "notFound" | "ready" | "unauthorized" };

async function targetExists(target: FreshnessTarget): Promise<boolean> {
  if (target.kind === "exam") {
    const count = await countRows(
      prisma.orm.public.ExamBlueprint.where({ id: target.examBlueprintId }),
    );

    return count > 0;
  }

  const count = await countRows(
    prisma.orm.public.Source.where((row) => and(row.id.eq(target.sourceId), row.url.isNotNull())),
  );

  return count > 0;
}

function getTargetId(target: FreshnessTarget): string {
  return target.kind === "exam" ? target.examBlueprintId : target.sourceId;
}

/** Whether `command` may run on `target` now: a staff passkey approved this command on it. */
export async function approveFreshnessCommand({
  approval,
  command,
  target,
}: {
  approval?: PasskeyAssertion;
  command: FreshnessCommand;
  target: FreshnessTarget;
}): Promise<FreshnessCommandAccess> {
  const targetId = getTargetId(target);

  const gate = await approveStaffWrite({
    approval,
    write: { command, kind: "freshnessCommand", targetId, targetKind: target.kind },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!isUuid(targetId) || !(await targetExists(target))) {
    return { status: "notFound" };
  }

  return { status: "ready" };
}
