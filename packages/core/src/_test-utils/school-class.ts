import { type TransactionClient, prisma } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";

/** Stands in for `inSchools`. */
export function asSchool<T>(
  schoolId: string,
  run: (db: TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT set_config('app.school_ids', ${[schoolId]}::uuid[]::text, true),
        set_config('app.school_id', ${schoolId}, true),
        set_config('app.keeps_records', 'on', true),
        set_config('role', 'zoonk_schools', true)`;

    return run(tx);
  });
}

/** One class of a made-up school, open all year, with as many students as asked. */
export async function schoolClassFixture({ students = 1 }: { students?: number } = {}) {
  const { id: schoolId } = await organizationFixture({ kind: "school", name: "Riverbend School" });

  await prisma.school.create({
    data: {
      confirmedAt: new Date(),
      id: schoolId,
      name: "Riverbend School",
      place: "US",
      timeZone: "America/Los_Angeles",
    },
  });

  return asSchool(schoolId, async (db) => {
    const year = await db.schoolYear.create({
      data: {
        endsOn: new Date("2027-06-11"),
        name: "2026–27",
        rules: {},
        startsOn: new Date("2026-09-01"),
        state: "open",
      },
    });

    const { id: classId } = await db.schoolClass.create({
      data: { gradeKeys: ["6"], name: "6A", yearId: year.id },
    });

    const { id: classSubjectId } = await db.classSubject.create({
      data: { classId, subjectKey: "math" },
    });

    const people = await db.schoolPerson.createManyAndReturn({
      data: Array.from({ length: students }, (_, index) => ({
        givenName: `Student ${index + 1}`,
        searchName: `student ${index + 1}`,
      })),
    });

    const enrollments = await db.enrollment.createManyAndReturn({
      data: people.map((person, index) => ({
        classId,
        gradeKey: "6",
        number: index + 1,
        personId: person.id,
        startsOn: new Date("2026-09-01"),
      })),
    });

    return { classId, classSubjectId, enrollments, schoolId };
  });
}

type SchoolClass = Awaited<ReturnType<typeof schoolClassFixture>>;

type GivenWork = Extract<
  Parameters<TransactionClient["assignment"]["create"]>[0]["data"],
  { classSubjectId: string }
>;

/** Gives work to the whole class, and opens it for every student in it. */
export function givenWorkFixture(
  { classId, classSubjectId, enrollments, schoolId }: SchoolClass,
  given: Pick<GivenWork, "content" | "kind"> & Partial<GivenWork>,
) {
  return asSchool(schoolId, async (db) => {
    const assignment = await db.assignment.create({ data: { classId, classSubjectId, ...given } });

    const works = await db.work.createManyAndReturn({
      data: enrollments.map((enrollment) => ({
        assignmentId: assignment.id,
        classId,
        enrollmentId: enrollment.id,
        personId: enrollment.personId,
        variant: "A",
      })),
    });

    return { assignment, works };
  });
}
