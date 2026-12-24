import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { writeZoonkHistory } from "../access/history";
import { getTeamsTag } from "../access/run-teams-capability";
import { endAiCeiling } from "../money/_utils/ai-ceiling";
import { findTeamsSigner } from "./teams-customers-db";

/** Our team talked to a company that needs more AI than a card that never paid gets. */
export async function liftAiCeiling({
  approval,
  organizationId,
}: {
  approval?: PasskeyAssertion;
  organizationId: string;
}) {
  const gate = await approveStaffWrite({
    approval,
    write: { kind: "liftAiCeiling", organizationId },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!(await findTeamsSigner(organizationId))) {
    return { status: "notFound" as const };
  }

  await prisma.$transaction(async (tx) => {
    if (await endAiCeiling(tx, { now: new Date(), organizationId })) {
      await writeZoonkHistory(tx, {
        entry: { after: null, before: null, what: "liftAiCeiling" },
        organizationId,
      });
    }
  });

  revalidateCourseContent([getTeamsTag(organizationId)]);
  return { status: "done" as const };
}
