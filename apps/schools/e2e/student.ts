import { randomUUID } from "node:crypto";
import { type BrowserContext } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { type StudentPlace } from "../../../packages/core/scripts/write-student-keys";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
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
  const helpers = await asSchool(schoolId, async (db) => {
    const teacher = await db.schoolPerson.findFirstOrThrow({ where: { givenName: "Grace" } });

    const counselor = await db.schoolPerson.create({
      data: {
        givenName: "Nadia",
        roles: { create: { reach: "school", role: "counselor" } },
        searchName: "nadia",
      },
    });

    return [teacher.id, counselor.id];
  });

  await prisma.school.update({ data: { settings: { helpers } }, where: { id: schoolId } });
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

  const card = await asSchool(schoolId, async (db) => {
    const { id } = await db.enrollment.findFirstOrThrow({ where: { endsOn: null, personId } });

    return db.schoolKey.create({
      data: { digest: randomUUID(), enrollmentId: id, kind: "card" },
      select: { id: true },
    });
  });

  await prisma.schoolSession.create({
    data: {
      endsAt: FAR,
      keyId: card.id,
      kind: "student",
      personId,
      schoolId,
      tokenDigest: digestToken(token),
    },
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
