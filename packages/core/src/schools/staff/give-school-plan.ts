import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type TransactionClient, db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { endContract } from "../../contracts/change-contract";
import { giveContract } from "../../contracts/give-contract";

/**
 * A school's network and its schools, or the school alone: whoever two plans could meet on. Null for one that's
 * being deleted, which takes no plan.
 */
export async function findSigner(organizationId: string, client: TransactionClient = db) {
  const school = isUuid(organizationId)
    ? await client.query.schools.findFirst({
        columns: { id: true, kind: true, parentId: true, timeZone: true },
        where: {
          NOT: { dues: { begunAt: { isNotNull: true }, kind: "deleteSchool" } },
          id: organizationId,
        },
      })
    : null;

  if (!school) {
    return null;
  }

  const headId = school.parentId ?? school.id;

  const inside = await client.query.schools.findMany({
    columns: { id: true },
    where: { parentId: headId },
  });

  return {
    headId,
    kind: school.kind,
    memberIds: [headId, ...inside.map(({ id }) => id)],
    timeZone: school.timeZone,
  };
}

/**
 * What our team agreed with a school or a network, which opens on its first day in every school it covers. It
 * never says who answers for a school's records: that's the agreement.
 */
export function giveSchoolPlan({
  approval,
  schoolId,
  sent,
}: {
  approval?: PasskeyAssertion;
  schoolId: string;
  sent: unknown;
}) {
  return giveContract({ approval, findSigner, organizationId: schoolId, product: "schools", sent });
}

export async function endSchoolPlan({
  approval,
  contractId,
  lastDay,
  schoolId,
  why,
}: {
  approval?: PasskeyAssertion;
  contractId: string;
  lastDay: string;
  schoolId: string;
  why: string;
}) {
  const signer = await findSigner(schoolId);

  return signer
    ? endContract({ approval, contractId, family: signer, lastDay, product: "schools", why })
    : { status: "notFound" as const };
}
