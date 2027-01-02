import { randomUUID } from "node:crypto";
import { type BrowserContext, type Page } from "@playwright/test";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { expect } from "@zoonk/e2e/fixtures";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { asSchool, schoolClassFixture } from "../../../packages/core/src/_test-utils/school-class";
import { seedContract } from "../../../packages/core/src/contracts/seed-contract";
import { setSettings } from "../../../packages/core/src/schools/_test-utils/set-settings";
import { type writeItems } from "../../../packages/core/src/schools/_test-utils/written-item";
import { openYear } from "../../../packages/core/src/schools/places/open-year";
import { signInNewPerson } from "./account";
import { runInCore } from "./run-in-core";

const DAYS_AROUND_NOW = 30;

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * MS_PER_DAY).toISOString().slice(0, "YYYY-MM-DD".length);
}

/** Every day has classes and no hour is quiet, so a holiday or a night never changes what a test finds. */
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

  await setSettings(schoolId, { quietHours: { from: "00:00", to: "00:00" } });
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

  await seedContract({
    contract: {
      endsOn: "2099-12-31",
      plan: "schoolAndLessons",
      price: {
        amount: 120_000,
        currency: "USD",
        payEveryMonths: null,
        payHow: "check",
        unit: "everyone",
      },
      startsOn: "2020-01-01",
    },
    ids: { contractId: randomUUID(), organizationId: schoolId, subscriptionId: randomUUID() },
    product: "schools",
    timeZone: "UTC",
  });

  return { ...schoolClass, email, teacherId: personId };
}

type SchoolClass = Pick<
  Awaited<ReturnType<typeof schoolClassFixture>>,
  "classId" | "classSubjectId" | "schoolId"
>;

/** Changes what a class studies or when, as its setup would. */
export async function changeSubject(
  { classSubjectId, schoolId }: SchoolClass,
  changes: Partial<typeof tables.classSubjects.$inferInsert>,
) {
  await asSchool(schoolId, (client) =>
    client
      .update(tables.classSubjects)
      .set(changes)
      .where(eq(tables.classSubjects.id, classSubjectId))
      .returning()
      .then(foundRow),
  );
}

/** Work for the whole class that no student has opened yet. */
export async function giveWork(
  { classId, classSubjectId, schoolId, teacherId }: SchoolClass & { teacherId: string },
  given: Pick<typeof tables.assignments.$inferInsert, "content" | "kind" | "title">,
): Promise<string> {
  const { id } = await asSchool(schoolId, (client) =>
    client
      .insert(tables.assignments)
      .values({ classId, classSubjectId, givenById: teacherId, ...given })
      .returning()
      .then(foundRow),
  );

  return id;
}

/** Gives what the teacher has just written, with no day to hand it in by, and finds it with the class's other work. */
export async function giveForAnyDay(
  page: Page,
  { classId, title }: { classId: string; title: string },
) {
  await page.getByRole("button", { name: /^By |^Due any day$/u }).click();
  await page.getByRole("radio", { name: "Any day" }).click();
  await page.getByRole("button", { name: /^Give it to/u }).click();

  await expect(page).toHaveURL((url) => url.pathname.endsWith(`/classes/${classId}`));

  await page.goto(`/classes/${classId}/work`);

  await expect(page.getByRole("link", { name: title })).toBeVisible();
}

/** A teacher on the page where they give their only student something, by the way in its address. */
export async function openGive({
  make,
  page,
  ...device
}: {
  baseURL: string | undefined;
  context: BrowserContext;
  make?: "writing";
  page: Page;
}) {
  const schoolClass = await signInTeacher({ ...device, students: 1 });
  await page.goto(`/classes/${schoolClass.classId}/give${make ? `?make=${make}` : ""}`);
  return schoolClass;
}

/** The student on `student` hands it in, and their teacher opens it to check. */
export async function checkHandedIn(
  page: Page,
  { student, title }: { student: Page; title: string },
) {
  await student.getByRole("button", { name: "Hand it in" }).click();

  await expect(student.getByText("Your teacher has it")).toBeVisible();

  await page.reload();
  await page.getByRole("link", { name: title }).click();
  await page.getByRole("link", { exact: true, name: "Check 1" }).click();
}

/** A teacher whose class has math every day at 7:30, from a curriculum with a class ready for its first topic. */
export async function signInMathTeacher({
  isWriting = false,
  question,
  ...input
}: {
  baseURL: string | undefined;
  context: BrowserContext;
  /** The curriculum is about writing, and its first topic has something to write too. */
  isWriting?: boolean;
  /** What the bank asks about the first topic. */
  question?: string;
  students?: number;
}) {
  const [schoolClass, written] = await Promise.all([
    signInTeacher(input),
    runInCore("write-curriculum.ts", { isWriting, question }),
  ]);

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core's own script wrote it.
  const { curriculum, first } = JSON.parse(written) as Awaited<ReturnType<typeof writeItems>>;

  await changeSubject(schoolClass, {
    grades: [{ curriculum, grade: "6" }],
    meets: Array.from({ length: DAYS_PER_WEEK }, (_, day) => ({
      day: day + 1,
      ends: "08:20",
      starts: "07:30",
    })),
  });

  return { ...schoolClass, curriculum, itemId: first };
}
