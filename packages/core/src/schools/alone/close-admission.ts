import "server-only";
import { type TransactionClient, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { type SchoolsDb, setUpNewSchool } from "../access/in-schools";
import { toSchoolTarget } from "../access/targets";
import { writeSchoolHistory } from "../history/write-history";
import { stopKeys } from "../keys/live-keys";
import { liveRole } from "../roles/role-rules";
import { readSchoolSettings } from "../schools/school-settings";

export const COLLEAGUE_ROLE = "colleague";

/** Answers, approvals and stops of one space take turns here, so the last one is read by the next. */
export async function holdSpace(tx: TransactionClient, schoolId: string): Promise<void> {
  await tx.execute(sql`SELECT 1 FROM schools WHERE id = ${schoolId}::uuid FOR UPDATE`);
}

/** Every student is out on every device, and none comes back in with what they had there. */
export async function endStudentSessions(tx: TransactionClient, schoolId: string): Promise<void> {
  await tx
    .delete(tables.schoolSessions)
    .where(matching.schoolSessions({ kind: "student", schoolId }));
}

/** Their link opens nothing, and they answer nobody there. All of them, or all but one, or one. */
export async function endColleagues(
  client: SchoolsDb,
  { exceptId, now, onlyId }: { exceptId?: string | null; now: Date; onlyId?: string },
): Promise<void> {
  const colleagues = await client.query.schoolRoles.findMany({
    columns: { id: true, personId: true },
    where: {
      ...liveRole(now),
      role: COLLEAGUE_ROLE,
      ...(exceptId && { personId: { ne: exceptId } }),
      ...(onlyId && { personId: onlyId }),
    },
  });

  for (const { id, personId } of colleagues) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await stopKeys({ db: client, kind: "invitation", now, owner: { personId } });

    // oxlint-disable-next-line no-await-in-loop -- See above.
    await client
      .update(tables.schoolRoles)
      .set({ endsAt: now })
      .where(eq(tables.schoolRoles.id, id));

    // oxlint-disable-next-line no-await-in-loop -- See above.
    await client.delete(tables.schoolLogins).where(eq(tables.schoolLogins.personId, personId));
  }
}

/** The teacher answers by themselves, for whoever asked before. */
export async function leaveTeacherAnswering(
  tx: TransactionClient,
  schoolId: string,
): Promise<void> {
  const school = await tx.query.schools
    .findFirst({ columns: { settings: true }, where: { id: schoolId } })
    .then(foundRow);

  const { helpers, ...settings } = readSchoolSettings(school.settings);
  const [teacherId] = helpers;

  await tx
    .update(tables.schools)
    .set({ settings: { ...settings, helpers: teacherId ? [teacherId] : [] } })
    .where(eq(tables.schools.id, schoolId));
}

/** A list nobody finished may still hold students' emails, which only a space whose students log in keeps. */
async function eraseUnfinishedLists(client: SchoolsDb): Promise<void> {
  await client
    .delete(tables.schoolImports)
    .where(matching.schoolImports({ state: { in: ["asking", "reading"] } }));
}

export type ClosedBy = "colleagueLeft" | "colleagueSaidNo" | "teacherTookBack" | "zoonkStopped";

/**
 * Ends the request a space has open, and with it every student's way in. Whoever calls it checked who may and holds the
 * space. The teacher still answers a student who asked for them before, and so does the colleague unless they're the
 * one who left.
 */
export async function closeAdmission(
  tx: TransactionClient,
  {
    actor,
    admissionId,
    by,
    now,
    schoolId,
    staff,
  }: {
    /** Null for our team, and for a colleague who never logged in. */
    actor: { name: string; personId: string; role: string } | null;
    admissionId: string;
    by: ClosedBy;
    now: Date;
    schoolId: string;
    staff?: { note: string | null; userId: string };
  },
): Promise<void> {
  await tx
    .update(tables.schoolAdmissions)
    .set({
      ...(by === "colleagueSaidNo" ? { colleagueSaidNoAt: now } : { stoppedAt: now }),
      ...(staff && { checkNote: staff.note, checkedById: staff.userId }),
    })
    .where(eq(tables.schoolAdmissions.id, admissionId));

  const { rowCount: wereIn } = await tx
    .update(tables.schools)
    .set({ admitsStudentsAt: null })
    .where(matching.schools({ admitsStudentsAt: { isNotNull: true }, id: schoolId }));

  await endStudentSessions(tx, schoolId);

  await setUpNewSchool({ id: schoolId, tx }, async (client) => {
    if (wereIn) {
      await eraseUnfinishedLists(client);
    }

    if (by !== "zoonkStopped") {
      await endColleagues(client, { now });
    }

    await writeSchoolHistory({
      db: client,
      entry: {
        action: "change",
        actor,
        after: { by },
        area: "settings",
        before: null,
        capability: "closeStudentLogins",
        target: toSchoolTarget(schoolId),
      },
    });
  });

  if (by !== "zoonkStopped") {
    await leaveTeacherAnswering(tx, schoolId);
  }
}
