import { type TransactionClient, db, foundRow, sql, tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";

/** Stands in for `inSchools`. */
export function asSchool<T>(
  schoolId: string,
  run: (client: TransactionClient) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`
      SELECT set_config('app.school_ids', ${sql.param([schoolId])}::uuid[]::text, true),
        set_config('app.school_id', ${schoolId}, true),
        set_config('app.keeps_records', 'on', true),
        set_config('role', 'zoonk_schools', true)`);

    return run(tx);
  });
}

/** One class of a made-up school, open all year, with as many students as asked. */
export async function schoolClassFixture({ students = 1 }: { students?: number } = {}) {
  const { id: schoolId } = await organizationFixture({ kind: "school", name: "Riverbend School" });

  await db
    .insert(tables.schools)
    .values({
      confirmedAt: new Date(),
      id: schoolId,
      name: "Riverbend School",
      place: "US",
      timeZone: "America/Los_Angeles",
    });

  return asSchool(schoolId, async (client) => {
    const year = foundRow(
      await client
        .insert(tables.schoolYears)
        .values({
          endsOn: new Date("2027-06-11"),
          name: "2026–27",
          rules: {},
          startsOn: new Date("2026-09-01"),
          state: "open",
        })
        .returning(),
    );

    const { id: classId } = foundRow(
      await client
        .insert(tables.schoolClasses)
        .values({ gradeKeys: ["6"], name: "6A", yearId: year.id })
        .returning(),
    );

    const { id: classSubjectId } = foundRow(
      await client.insert(tables.classSubjects).values({ classId, subjectKey: "math" }).returning(),
    );

    const people = await client
      .insert(tables.schoolPeople)
      .values(
        Array.from({ length: students }, (_, index) => ({
          givenName: `Student ${index + 1}`,
          searchName: `student ${index + 1}`,
        })),
      )
      .returning();

    const enrollments = await client
      .insert(tables.enrollments)
      .values(
        people.map((person, index) => ({
          classId,
          gradeKey: "6",
          number: index + 1,
          personId: person.id,
          startsOn: new Date("2026-09-01"),
        })),
      )
      .returning();

    return { classId, classSubjectId, enrollments, schoolId };
  });
}

type SchoolClass = Awaited<ReturnType<typeof schoolClassFixture>>;

type GivenWork = typeof tables.assignments.$inferInsert;

/** Gives work to the whole class, and opens it for every student in it. */
export function givenWorkFixture(
  { classId, classSubjectId, enrollments, schoolId }: SchoolClass,
  given: Pick<GivenWork, "content" | "kind"> & Partial<GivenWork>,
) {
  return asSchool(schoolId, async (client) => {
    const assignment = foundRow(
      await client
        .insert(tables.assignments)
        .values({ classId, classSubjectId, ...given })
        .returning(),
    );

    const works = await client
      .insert(tables.works)
      .values(
        enrollments.map((enrollment) => ({
          assignmentId: assignment.id,
          classId,
          enrollmentId: enrollment.id,
          personId: enrollment.personId,
          variant: "A",
        })),
      )
      .returning();

    return { assignment, works };
  });
}
