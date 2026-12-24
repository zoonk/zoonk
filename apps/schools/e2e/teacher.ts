import { randomUUID } from "node:crypto";
import { type BrowserContext } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { asSchool, schoolClassFixture } from "../../../packages/core/src/_test-utils/school-class";
import { openYear } from "../../../packages/core/src/schools/places/open-year";
import { writeContract } from "../../../packages/core/src/schools/seed/write-contract";
import { signInNewPerson } from "./account";

const DAYS_AROUND_NOW = 30;

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * MS_PER_DAY).toISOString().slice(0, "YYYY-MM-DD".length);
}

/** Every day has classes, so a weekend or a holiday never changes what a test finds. */
function openEveryDay() {
  const opened = openYear({
    changes: { week: Array.from({ length: DAYS_PER_WEEK }, (_, day) => day) },
    code: "default",
    dates: { ends: daysFromNow(DAYS_AROUND_NOW), starts: daysFromNow(-DAYS_AROUND_NOW) },
    year: new Date().getUTCFullYear(),
  });

  if (!opened.ok) {
    throw new Error(opened.issues.join(", "));
  }

  return opened.rules;
}

/** Signs in a new teacher of a new class, at a school whose plan has everything, whose students are called "Student 1" and so on. */
export async function signInTeacher({
  baseURL,
  context,
  students = 3,
}: {
  baseURL: string | undefined;
  context: BrowserContext;
  students?: number;
}) {
  const [{ id: userId }, schoolClass] = await Promise.all([
    signInNewPerson({ baseURL, context, name: "Grace Lin" }),
    schoolClassFixture({ students }),
  ]);

  const { classId, schoolId } = schoolClass;
  const rules = openEveryDay();

  const personId = await asSchool(schoolId, async (db) => {
    await db.schoolYear.updateMany({
      data: { endsOn: new Date(rules.ends), rules, startsOn: new Date(rules.starts) },
    });

    await db.enrollment.updateMany({ data: { startsOn: new Date(rules.starts) } });

    const person = await db.schoolPerson.create({
      data: {
        givenName: "Grace",
        roles: { create: { classId, reach: "schoolClass", role: "teacher" } },
        searchName: "grace",
      },
    });

    return person.id;
  });

  await prisma.schoolLogin.create({ data: { personId, schoolId, userId } });

  await writeContract({
    contract: { endsOn: "2099-12-31", plan: "schoolAndLessons", startsOn: "2020-01-01" },
    ids: { contractId: randomUUID(), organizationId: schoolId, subscriptionId: randomUUID() },
    timeZone: "America/Los_Angeles",
  });

  return schoolClass;
}
