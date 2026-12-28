import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb, besideSchools } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";

/**
 * More than the staff of a large school. Anybody can open one, so until our team knows who answers for it this is all
 * the email it sends to people who may never have heard of it. Codes to print have no limit.
 */
const MOST_UNCONFIRMED = 200;

/**
 * Counts emails before they go, for a school nobody confirmed. The others of whoever sends count too, so opening many
 * schools sends no more than one does.
 */
export async function claimEmails({
  count,
  db,
  personId,
  school,
}: {
  count: number;
  db: SchoolsDb;
  personId: string;
  school: Pick<SchoolFacts, "isConfirmed">;
}): Promise<void> {
  if (count === 0 || school.isConfirmed) {
    return;
  }

  await besideSchools(db, async (tx) => {
    const { schoolId, userId } = foundRow(
      await tx.query.schoolLogins.findFirst({
        columns: { schoolId: true, userId: true },
        where: { personId },
      }),
    );

    // One person's schools take turns, and so do several people of one school.
    await tx.execute(sql`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`);
    await tx.execute(sql`SELECT 1 FROM schools WHERE id = ${schoolId}::uuid FOR NO KEY UPDATE`);

    const unconfirmed = await tx.query.schools.findMany({
      columns: { id: true, invitesEmailed: true },
      where: { confirmedAt: { isNull: true }, logins: { userId } },
    });

    const sent = unconfirmed.reduce((sum, { invitesEmailed }) => sum + invitesEmailed, 0);

    if (sent + count > MOST_UNCONFIRMED) {
      return refuse("tooManyEmails");
    }

    await tx
      .update(tables.schools)
      .set({ invitesEmailed: sql`${tables.schools.invitesEmailed} + ${count}` })
      .where(eq(tables.schools.id, schoolId));
  });
}
