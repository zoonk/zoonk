import { randomUUID } from "node:crypto";
import { db, desc, tables } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";
import { ensureKeys } from "../keys/live-keys";
import { digestToken } from "../sessions/school-session-token";

const FAR = new Date("2099-01-01");

export type SchoolSessionInput = {
  kind?: "family" | "student";
  personId: string;
  schoolId: string;
};

/** The card of the class they were in last, as if they had just used it. */
async function openCard({
  personId,
  schoolId,
}: Pick<SchoolSessionInput, "personId" | "schoolId">): Promise<string | null> {
  const id = await workInSchool(schoolId, async ({ db: client, school }) => {
    const enrollment = school.keepsRecords
      ? await client.query.enrollments.findFirst({
          orderBy: (row) => [desc(row.endsOn), desc(row.startsOn)],
          where: { kind: "main", personId },
        })
      : null;

    const owners = enrollment ? [{ enrollmentId: enrollment.id }] : [];
    const [key] = await ensureKeys({ db: client, kind: "card", now: new Date(), owners });
    return key?.id ?? null;
  });

  return id ?? null;
}

export async function addSchoolSession({
  kind = "student",
  ...who
}: SchoolSessionInput): Promise<string> {
  const token = randomUUID();
  const keyId = kind === "student" ? await openCard(who) : null;

  await db
    .insert(tables.schoolSessions)
    .values({ ...who, endsAt: FAR, keyId, kind, tokenDigest: digestToken(token) });

  return token;
}
