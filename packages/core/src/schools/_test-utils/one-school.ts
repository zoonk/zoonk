import { randomUUID } from "node:crypto";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { type SchoolsDb } from "../access/in-schools";
import { recordSecondStep } from "../access/second-step";
import { workInSchool } from "../access/work-in-school";
import {
  type SeededClass,
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "../seed/seeded-ids";
import { type SeededAdult, type SeededSchool, writeSchool } from "../seed/write-school";
import { signInToSchool } from "./sign-in";

const PRINCIPAL = { name: ["Paula", "Nadar"], role: "principal" } as const;

/** One school with whoever a test needs in it, and its principal signed in. */
export async function makeOneSchool({
  classes = [],
  staff = [],
  ...school
}: Partial<Omit<SeededSchool, "key" | "staff">> & {
  classes?: readonly SeededClass[];
  staff?: readonly SeededAdult[];
}) {
  const key = randomUUID();
  const account = await userFixture({ name: "Paula Nadar" });

  const schoolId = await writeSchool({
    classes,
    confirmed: true,
    key,
    name: "Riverside School",
    place: "US-TX",
    staff: [{ ...PRINCIPAL, email: account.email }, ...staff],
    timeZone: "America/Chicago",
    year: 2026,
    ...school,
  });

  await signInToSchool(account);

  return {
    classId: (name: string) => seededClassId(key, name),
    enrollmentId: (name: readonly [string, string]) => seededEnrollmentId(key, name),
    personId: (name: readonly [string, string]) => seededPersonId(key, name),
    schoolId,
    /** Its principal again, after someone else. */
    signIn: () => signInToSchool(account),
    /** The same, having just shown it's them. */
    signInAgain: async () =>
      recordSecondStep({ sessionId: await signInToSchool(account), userId: account.id }),
    subjectId: (name: string, subject: string) => seededSubjectId(key, { name, subject }),
    /** Reads or writes the school's rows with no person behind it. */
    within: async <T>(run: (db: SchoolsDb) => Promise<T>): Promise<T> => {
      const result = await workInSchool(schoolId, async ({ db }) => ({ value: await run(db) }));

      if (!result) {
        throw new Error("The school is gone");
      }

      return result.value;
    },
    yearId: seededId(key, "year"),
  };
}
