import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { sendTeacherLetIn } from "@zoonk/auth/teacher-alone-emails";
import { type SchoolAdmission, type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { isUuid } from "@zoonk/utils/uuid";
import { type StaffSessionRefusal } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { setUpNewSchool } from "../access/in-schools";
import { toSchoolTarget } from "../access/targets";
import {
  closeAdmission,
  endColleagues,
  endStudentSessions,
  holdSpace,
} from "../alone/close-admission";
import { OPEN_ADMISSION, readAgeAlone } from "../alone/open-admission";
import { writeSchoolHistory } from "../history/write-history";
import { liveRole } from "../roles/role-rules";
import { readHelperAddress } from "../safety/helper-address";
import { getSchoolsApp } from "../schools-app";
import { readSchoolSettings } from "../schools/school-settings";

export type SettleAdmissionResult =
  | StaffSessionRefusal
  | StaffWriteHold
  | {
      status:
        | "approved"
        /** Its colleague hasn't said yes, or one of the two isn't there anymore. */
        | "notBothHere"
        | "notFound"
        /** Its place has no law we read that lets a teacher alone do it. */
        | "notHere"
        | "refused"
        | "stopped";
    };

type Settling = { admissionId: string; approval?: PasskeyAssertion; note: string | null };

/** The request while it's open, with its space held, so two answers never both count. */
async function holdOpen(tx: TransactionClient, admissionId: string) {
  const known = await tx.query.schoolAdmissions.findFirst({
    columns: { schoolId: true },
    where: { id: admissionId },
  });

  if (!known) {
    return null;
  }

  await holdSpace(tx, known.schoolId);

  return tx.query.schoolAdmissions
    .findFirst({
      where: { ...OPEN_ADMISSION, acceptedAt: { isNotNull: true }, id: admissionId },
      with: {
        school: {
          columns: { confirmedAt: true, id: true, kind: true, place: true, settings: true },
          with: { logins: { columns: { personId: true, userId: true } } },
        },
      },
    })
    .then((row) => row ?? null);
}

type Held = NonNullable<Awaited<ReturnType<typeof holdOpen>>>;

/** The teacher and the colleague, each with an account of their own. */
function findBoth({ askedById, colleagueId, colleagueSaidYesAt, school }: Held): string[] | null {
  const userOf = (personId: string | null) =>
    school.logins.find((login) => login.personId === personId)?.userId;

  const [teacher, colleague] = [userOf(askedById), userOf(colleagueId)];

  return colleagueSaidYesAt && colleagueId && teacher && colleague && teacher !== colleague
    ? [askedById, colleagueId]
    : null;
}

/**
 * Opens the space to its students: the date, and the two who answer, told at the same moment. It says whether both still
 * had their place there.
 */
async function letIn(
  tx: TransactionClient,
  {
    helpers,
    now,
    schoolId,
    settings,
  }: { helpers: string[]; now: Date; schoolId: string; settings: unknown },
): Promise<boolean> {
  let here = 0;

  await setUpNewSchool({ id: schoolId, tx }, async (client) => {
    const people = await client.query.schoolPeople.findMany({
      columns: { id: true },
      where: { id: { in: helpers }, roles: liveRole(now) },
    });

    here = people.length;

    if (here === helpers.length) {
      await endColleagues(client, { exceptId: helpers[1] ?? null, now });

      await writeSchoolHistory({
        db: client,
        entry: {
          action: "change",
          actor: null,
          after: { helpers },
          area: "settings",
          before: null,
          capability: "openStudentLogins",
          target: toSchoolTarget(schoolId),
        },
      });
    }
  });

  if (here !== helpers.length) {
    return false;
  }

  await tx
    .update(tables.schools)
    .set({
      admitsStudentsAt: now,
      settings: { ...readSchoolSettings(settings), helperMinutes: 0, helpers },
    })
    .where(eq(tables.schools.id, schoolId));

  // Nothing of an earlier time comes back to life with it.
  await endStudentSessions(tx, schoolId);
  return true;
}

/** The teacher has waited for us. Their students may log in whether or not the email goes. */
async function tellTeacher({ askedById, schoolId }: SchoolAdmission): Promise<void> {
  const { error } = await safeAsync(async () => {
    const address = await readHelperAddress({ personId: askedById, schoolId });

    if (address) {
      const { email, language } = address;
      const url = new URL("/today", getSchoolsApp()).toString();
      await sendTeacherLetIn({ email, language, url });
    }
  });

  if (error) {
    reportFailure("A teacher alone wasn't told their students may log in", {
      error,
      key: "teacherLetIn",
    });
  }
}

/**
 * After looking at who the teacher and their colleague are: their students of 13 or older log in, or don't. It opens a
 * student's way in alone. Birth dates, families, photos and health stay refused by the database.
 */
export async function settleAdmission({
  admissionId,
  approval,
  isApproved,
  note,
}: Settling & { isApproved: boolean }): Promise<SettleAdmissionResult> {
  const gate = await approveStaffWrite({
    approval,
    write: { admissionId, isApproved, kind: "settleTeacherAlone", note },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!isUuid(admissionId)) {
    return { status: "notFound" };
  }

  const settled = await db.transaction(async (tx) => {
    const now = new Date();
    const held = await holdOpen(tx, admissionId);

    if (!held || held.approvedAt) {
      return { status: "notFound" as const };
    }

    const checked = { checkNote: note, checkedById: gate.userId };
    const { school } = held;

    if (!isApproved) {
      await tx
        .update(tables.schoolAdmissions)
        .set({ ...checked, refusedAt: now })
        .where(eq(tables.schoolAdmissions.id, admissionId));

      return { status: "refused" as const };
    }

    if (readAgeAlone({ ...school, isConfirmed: school.confirmedAt !== null }) === null) {
      return { status: "notHere" as const };
    }

    const helpers = findBoth(held);

    if (
      !helpers ||
      !(await letIn(tx, { helpers, now, schoolId: school.id, settings: school.settings }))
    ) {
      return { status: "notBothHere" as const };
    }

    const approved = foundRow(
      await tx
        .update(tables.schoolAdmissions)
        .set({ ...checked, approvedAt: now })
        .where(eq(tables.schoolAdmissions.id, admissionId))
        .returning(),
    );

    return { approved, status: "approved" as const };
  });

  if (settled.status === "approved") {
    await tellTeacher(settled.approved);
  }

  return { status: settled.status };
}

/** Takes it back, and every student of theirs is out at once, wherever they were. */
export async function stopAdmission({
  admissionId,
  approval,
  note,
}: Settling): Promise<SettleAdmissionResult> {
  const gate = await approveStaffWrite({
    approval,
    write: { admissionId, kind: "stopTeacherAlone", note },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!isUuid(admissionId)) {
    return { status: "notFound" };
  }

  return db.transaction(async (tx) => {
    const held = await holdOpen(tx, admissionId);

    if (!held?.approvedAt) {
      return { status: "notFound" as const };
    }

    await closeAdmission(tx, {
      actor: null,
      admissionId,
      by: "zoonkStopped",
      now: new Date(),
      schoolId: held.schoolId,
      staff: { note, userId: gate.userId },
    });

    return { status: "stopped" as const };
  });
}
