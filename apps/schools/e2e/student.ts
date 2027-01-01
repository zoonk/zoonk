import { randomUUID } from "node:crypto";
import { type Browser, type BrowserContext, type Page } from "@playwright/test";
import { db, foundRow, tables } from "@zoonk/db";
import { type StudentPlace } from "../../../packages/core/scripts/write-student-keys";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { setSettings } from "../../../packages/core/src/schools/_test-utils/set-settings";
import {
  SCHOOL_SESSION_COOKIE,
  digestToken,
} from "../../../packages/core/src/schools/sessions/school-session-token";
import { runInCore } from "./run-in-core";

const FAR = new Date("2099-01-01");

/** What a child's teacher shows them to get in with: the class's code and their own pictures. */
export async function openStudentKeys(
  student: StudentPlace,
): Promise<{ code: string; pictures: string[] }> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The script's own answer.
  return JSON.parse(await runInCore("write-student-keys.ts", student)) as {
    code: string;
    pictures: string[];
  };
}

/** Two people answer when a student asks for someone, the teacher first, or no student gets in. */
async function nameHelpers(schoolId: string): Promise<void> {
  const helpers = await asSchool(schoolId, async (client) => {
    const teacher = foundRow(
      await client.query.schoolPeople.findFirst({ where: { givenName: "Grace" } }),
    );

    const counselor = await client
      .insert(tables.schoolPeople)
      .values({ givenName: "Nadia", searchName: "nadia" })
      .returning({ id: tables.schoolPeople.id })
      .then(foundRow);

    await client
      .insert(tables.schoolRoles)
      .values({ personId: counselor.id, reach: "school", role: "counselor" });

    return [teacher.id, counselor.id];
  });

  await setSettings(schoolId, { helpers });
}

/** Signs a student in on this device, as their class's code, card or picture would. */
export async function signInStudent({
  baseURL,
  context,
  personId,
  schoolId,
}: {
  baseURL: string | undefined;
  context: BrowserContext;
  personId: string;
  schoolId: string;
}): Promise<void> {
  await nameHelpers(schoolId);
  const token = randomUUID();

  const card = await asSchool(schoolId, async (client) => {
    const { id } = foundRow(
      await client.query.enrollments.findFirst({ where: { endsOn: { isNull: true }, personId } }),
    );

    return client
      .insert(tables.schoolKeys)
      .values({ digest: randomUUID(), enrollmentId: id, kind: "card" })
      .returning({ id: tables.schoolKeys.id })
      .then(foundRow);
  });

  await db
    .insert(tables.schoolSessions)
    .values({
      endsAt: FAR,
      keyId: card.id,
      kind: "student",
      personId,
      schoolId,
      tokenDigest: digestToken(token),
    });

  await context.addCookies([
    {
      httpOnly: true,
      name: SCHOOL_SESSION_COOKIE,
      secure: true,
      url: (baseURL ?? "").replace("http:", "https:"),
      value: token,
    },
  ]);
}

/** A device of its own where the class's first student is signed in. */
export async function openTablet({
  baseURL,
  browser,
  schoolClass: { enrollments, schoolId },
}: {
  baseURL: string | undefined;
  browser: Browser;
  schoolClass: { enrollments: { personId: string }[]; schoolId: string };
}) {
  const tablet = await browser.newContext({ baseURL });
  const { personId } = foundRow(enrollments[0]);
  await signInStudent({ baseURL, context: tablet, personId, schoolId });
  return { student: await tablet.newPage(), tablet };
}

/** Opens the first thing a student has to do, at the box their answer goes in. */
export async function startWork(student: Page) {
  await student.goto("/today");
  await student.getByRole("link", { name: "Start" }).click();
  return student.getByRole("textbox", { name: "Your answer" });
}
