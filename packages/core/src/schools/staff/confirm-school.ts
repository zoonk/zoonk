import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type StaffSessionRefusal } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";

export type SettleAgreementResult =
  | StaffSessionRefusal
  | StaffWriteHold
  | { status: "alreadyConfirmed" | "confirmed" | "notFound" | "refused" };

/**
 * After a call to the school's official contact: the person who accepted the agreement does answer for its
 * records, or doesn't. Yes opens birth dates, families and students' own way in, there and in every school
 * of a network. It gives no plan.
 */
export async function settleSchoolAgreement({
  agreementId,
  approval,
  isTheirs,
  note,
}: {
  agreementId: string;
  approval?: PasskeyAssertion;
  isTheirs: boolean;
  note: string | null;
}): Promise<SettleAgreementResult> {
  const gate = await approveStaffWrite({
    approval,
    write: { agreementId, isTheirs, kind: "settleSchoolAgreement", note },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!isUuid(agreementId)) {
    return { status: "notFound" };
  }

  return prisma.$transaction(async (tx) => {
    const now = new Date();

    const { count } = await tx.schoolAgreement.updateMany({
      data: {
        checkNote: note,
        checkedById: gate.userId,
        ...(isTheirs ? { checkedAt: now } : { refusedAt: now }),
      },
      where: { checkedAt: null, id: agreementId, refusedAt: null },
    });

    if (count === 0) {
      return { status: "notFound" as const };
    }

    if (!isTheirs) {
      return { status: "refused" as const };
    }

    const { school } = await tx.schoolAgreement.findUniqueOrThrow({
      select: { school: { select: { id: true, officialSchoolId: true } } },
      where: { id: agreementId },
    });

    // Two confirmed at once, or a second one opened from the same official school, take turns here.
    if (school.officialSchoolId) {
      await tx.$queryRaw`SELECT 1 FROM official_schools WHERE id = ${school.officialSchoolId}::uuid FOR UPDATE`;

      const other = await tx.school.findFirst({
        select: { id: true },
        where: {
          confirmedAt: { not: null },
          id: { not: school.id },
          officialSchoolId: school.officialSchoolId,
        },
      });

      if (other) {
        await tx.schoolAgreement.update({
          data: { checkNote: null, checkedAt: null, checkedById: null },
          where: { id: agreementId },
        });

        return { status: "alreadyConfirmed" as const };
      }
    }

    await tx.school.updateMany({
      data: { confirmedAt: now },
      where: { confirmedAt: null, id: school.id },
    });

    return { status: "confirmed" as const };
  });
}
