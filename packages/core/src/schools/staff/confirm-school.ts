import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { sendSchoolConfirmed } from "@zoonk/auth/school-emails";
import { db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { isUuid } from "@zoonk/utils/uuid";
import { type StaffSessionRefusal } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { readHelperAddress } from "../safety/helper-address";
import { getSchoolsApp } from "../schools-app";

export type SettleAgreementResult =
  | StaffSessionRefusal
  | StaffWriteHold
  | { status: "alreadyConfirmed" | "confirmed" | "notFound" | "refused" };

/** Whoever accepted has waited for us since. The school is confirmed whether or not the email goes. */
async function tellConfirmed(agreementId: string): Promise<void> {
  const { error } = await safeAsync(async () => {
    const { acceptedById, schoolId } = foundRow(
      await db.query.schoolAgreements.findFirst({ where: { id: agreementId } }),
    );

    const address = await readHelperAddress({ personId: acceptedById, schoolId });

    if (address) {
      await sendSchoolConfirmed({ ...address, url: new URL("/today", getSchoolsApp()).toString() });
    }
  });

  if (error) {
    reportFailure("A school wasn't told that it's confirmed", { error, key: "schoolConfirmed" });
  }
}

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

  const settled = await db.transaction(async (tx) => {
    const now = new Date();

    const count =
      (
        await tx
          .update(tables.schoolAgreements)
          .set({
            checkNote: note,
            checkedById: gate.userId,
            ...(isTheirs ? { checkedAt: now } : { refusedAt: now }),
          })
          .where(
            matching.schoolAgreements({
              checkedAt: { isNull: true },
              id: agreementId,
              refusedAt: { isNull: true },
            }),
          )
      ).rowCount ?? 0;

    if (count === 0) {
      return { status: "notFound" as const };
    }

    if (!isTheirs) {
      return { status: "refused" as const };
    }

    const { school } = foundRow(
      await tx.query.schoolAgreements.findFirst({
        columns: {},
        where: { id: agreementId },
        with: { school: { columns: { id: true, officialSchoolId: true } } },
      }),
    );

    // Two confirmed at once, or a second one opened from the same official school, take turns here.
    if (school.officialSchoolId) {
      await tx.execute(
        sql`SELECT 1 FROM official_schools WHERE id = ${school.officialSchoolId}::uuid FOR UPDATE`,
      );

      const other = await tx.query.schools.findFirst({
        columns: { id: true },
        where: {
          confirmedAt: { isNotNull: true },
          id: { ne: school.id },
          officialSchoolId: school.officialSchoolId,
        },
      });

      if (other) {
        foundRow(
          await tx
            .update(tables.schoolAgreements)
            .set({ checkNote: null, checkedAt: null, checkedById: null })
            .where(eq(tables.schoolAgreements.id, agreementId))
            .returning({ id: tables.schoolAgreements.id }),
        );

        return { status: "alreadyConfirmed" as const };
      }
    }

    await tx
      .update(tables.schools)
      .set({ confirmedAt: now })
      .where(matching.schools({ confirmedAt: { isNull: true }, id: school.id }));

    return { status: "confirmed" as const };
  });

  if (settled.status === "confirmed") {
    await tellConfirmed(agreementId);
  }

  return settled;
}
