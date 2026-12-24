import "server-only";
import { randomUUID } from "node:crypto";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { digestSecret } from "../access/seal";
import { toDay } from "../day/day-date";
import { toInstant } from "../day/school-time";
import { deriveCode } from "../keys/derive-key";

/** It's this class's, for the day: tomorrow another code opens it. */
async function findBoardKey({
  classId,
  db,
  endsAt,
  now,
}: {
  classId: string;
  db: SchoolsDb;
  endsAt: Date;
  now: Date;
}): Promise<string> {
  const live = { classId, endsAt: { gt: now }, kind: "board" as const, stoppedAt: null };
  const there = await db.schoolKey.findFirst({ orderBy: { createdAt: "asc" }, where: live });

  if (there) {
    return deriveCode(there);
  }

  const id = randomUUID();
  const code = deriveCode({ id, kind: "board" });

  await db.schoolKey.createMany({
    data: { classId, digest: digestBoardCode(code), endsAt, id, kind: "board" },
    skipDuplicates: true,
  });

  // Two codes can come out the same, so this asks for whichever is there now.
  const made = await db.schoolKey.findFirst({ orderBy: { createdAt: "asc" }, where: live });
  return made ? deriveCode(made) : refuse("tryAgain");
}

export function digestBoardCode(code: string): string {
  return digestSecret(`board:${code}`);
}

/** The code a projector's computer follows a class's board with, today. */
export const openBoard = defineSchoolChange({
  area: "teaching",
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  isPassing: true,
  name: "openBoard",
  output: z.object({ code: z.string() }),
  run: async ({ db, now, school: { timeZone }, target }) => {
    const { classId } = target;

    if (!classId) {
      return refuse("notThere");
    }

    const tomorrow = addIsoDays({ day: toDay(getSchoolDay({ now, timeZone })), days: 1 });
    const endsAt = toInstant({ day: tomorrow, time: "00:00", timeZone });
    const code = await findBoardKey({ classId, db, endsAt, now });
    return { after: {}, before: null, output: { code } };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
