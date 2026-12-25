import { type BrowserContext } from "@playwright/test";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { asSchool, schoolClassFixture } from "../../../packages/core/src/_test-utils/school-class";
import { type writeItems } from "../../../packages/core/src/schools/_test-utils/written-item";
import { openYear } from "../../../packages/core/src/schools/places/open-year";
import { signInNewPerson } from "./account";
import { runInCore } from "./run-in-core";

const DAYS_AROUND_NOW = 30;

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * MS_PER_DAY).toISOString().slice(0, "YYYY-MM-DD".length);
}

/** Every day has classes, so a weekend or a holiday never changes what a test finds. */
export async function openEveryDay(schoolId: string) {
  const opened = openYear({
    changes: { week: Array.from({ length: DAYS_PER_WEEK }, (_, day) => day) },
    code: "default",
    dates: { ends: daysFromNow(DAYS_AROUND_NOW), starts: daysFromNow(-DAYS_AROUND_NOW) },
    year: new Date().getUTCFullYear(),
  });

  if (!opened.ok) {
    throw new Error(opened.issues.join(", "));
  }

  const { rules } = opened;
  const [endsOn, startsOn] = [new Date(rules.ends), new Date(rules.starts)];

  await asSchool(schoolId, async (client) => {
    await client.update(tables.schoolYears).set({ endsOn, rules, startsOn });
    await client.update(tables.enrollments).set({ startsOn });
  });
}

/** Signs in a new teacher of a new class, at a school whose plan has everything, whose students are called "Student 1" and so on. */
export async function signInTeacher({
  baseURL,
  context,
  isPrincipal = false,
  students = 3,
}: {
  baseURL: string | undefined;
  context: BrowserContext;
  /** Has the whole school instead, and teaches nobody. */
  isPrincipal?: boolean;
  students?: number;
}) {
  const [{ email, id: userId }, schoolClass] = await Promise.all([
    signInNewPerson({ baseURL, context, name: "Grace Lin" }),
    schoolClassFixture({ students }),
  ]);

  const { classId, schoolId } = schoolClass;
  await openEveryDay(schoolId);

  const personId = await asSchool(schoolId, async (client) => {
    const person = await client
      .insert(tables.schoolPeople)
      .values({ givenName: "Grace", searchName: "grace" })
      .returning({ id: tables.schoolPeople.id })
      .then(foundRow);

    await client
      .insert(tables.schoolRoles)
      .values({
        personId: person.id,
        ...(isPrincipal
          ? { reach: "school", role: "principal" }
          : { classId, reach: "schoolClass", role: "teacher" }),
      });

    return person.id;
  });

  await db.insert(tables.schoolLogins).values({ personId, schoolId, userId });

  await db
    .insert(tables.subscriptions)
    .values({
      periodEnd: new Date("2099-12-31"),
      periodStart: new Date("2020-01-01"),
      plan: "schoolAndLessons",
      provider: "zoonk",
      referenceId: schoolId,
      status: "active",
    });

  return { ...schoolClass, email };
}

/** A teacher whose class has math every day at 7:30, from a curriculum with a class ready for its first topic. */
export async function signInMathTeacher({
  isWriting = false,
  ...input
}: {
  baseURL: string | undefined;
  context: BrowserContext;
  /** The curriculum is about writing, and its first topic has something to write too. */
  isWriting?: boolean;
  students?: number;
}) {
  const [schoolClass, written] = await Promise.all([
    signInTeacher(input),
    runInCore("write-curriculum.ts", { isWriting }),
  ]);

  const { classSubjectId, schoolId } = schoolClass;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core's own script wrote it.
  const { curriculum, first } = JSON.parse(written) as Awaited<ReturnType<typeof writeItems>>;

  await asSchool(schoolId, (client) =>
    client
      .update(tables.classSubjects)
      .set({
        grades: [{ curriculum, grade: "6" }],
        meets: Array.from({ length: DAYS_PER_WEEK }, (_, day) => ({
          day: day + 1,
          ends: "08:20",
          starts: "07:30",
        })),
      })
      .where(eq(tables.classSubjects.id, classSubjectId))
      .returning()
      .then(foundRow),
  );

  return { ...schoolClass, itemId: first };
}
