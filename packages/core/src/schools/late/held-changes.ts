import "server-only";
import { type SchoolReceipt, eq, foundRow, matching, tables } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { seal, unseal } from "../access/seal";
import { takeAttendance } from "../attendance/take-attendance";
import { deleteSchoolFiles } from "../data/school-files";
import { saveRoom } from "../room/save-room";
import { listSheetPictures, saveSheet } from "../tests/save-sheet";

/** Everything a phone may send after its person left. */
export const LATE_CHANGES = {
  attendance: takeAttendance,
  room: saveRoom,
  sheet: saveSheet,
} as const;

const heldSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("attendance"), sent: takeAttendance.input }),
  z.object({ kind: z.literal("room"), sent: saveRoom.input }),
  z.object({ kind: z.literal("sheet"), sent: saveSheet.input }),
]);

export type HeldChange = z.output<typeof heldSchema>;

type HeldRow = Pick<SchoolReceipt, "asked" | "capability">;

/** Null for one that no longer fits what's sent now. */
export function readHeldChange({ asked, capability }: HeldRow): HeldChange | null {
  const { sent } = z.object({ sent: z.unknown() }).parse(JSON.parse(unseal(asked ?? "")));
  const kind = Object.entries(LATE_CHANGES).find(([, { name }]) => name === capability)?.[0];
  const { data: held } = heldSchema.safeParse({ kind, sent });
  return held ?? null;
}

/** What waits and says anything of these people, whom it names by their place in a class. */
export async function findSentAbout(
  db: SchoolsDb,
  personIds: readonly string[],
): Promise<SchoolReceipt[]> {
  const places = await db.query.enrollments.findMany({
    columns: { id: true },
    where: { personId: { in: [...personIds] } },
  });

  if (places.length === 0) {
    return [];
  }

  const waiting = await db.query.schoolReceipts.findMany({ where: { outcome: "held" } });

  return waiting.filter(({ asked }) => {
    const sent = unseal(asked ?? "");
    return places.some(({ id }) => sent.includes(id));
  });
}

/** Deletes the pictures that came with sheets nobody keeps. One that's in a student's work by now stays. */
export async function deleteHeldPictures(
  db: SchoolsDb,
  rows: readonly (HeldRow & Pick<SchoolReceipt, "schoolId">)[],
): Promise<void> {
  const [first] = rows;

  const paths = rows.flatMap(({ schoolId, ...row }) => {
    const held = readHeldChange(row);

    return held?.kind === "sheet"
      ? listSheetPictures({ schoolId, sheet: held.sent }).map(({ pathname }) => pathname)
      : [];
  });

  if (!first || paths.length === 0) {
    return;
  }

  const works = await db.query.works.findMany({
    columns: { fileUrls: true },
    where: { fileUrls: { arrayOverlaps: [...paths] } },
  });

  const inWork = new Set(works.flatMap(({ fileUrls }) => fileUrls));

  await deleteSchoolFiles({
    paths: paths.filter((path) => !inWork.has(path)),
    schoolId: first.schoolId,
  });
}

/** Leaves nothing of these students in what waits: a sheet of theirs goes, and so does what they said in a room. */
export async function forgetHeldStudents(
  db: SchoolsDb,
  enrollmentIds: readonly string[],
): Promise<{ count: number }> {
  const theirs = new Set(enrollmentIds);

  const rows = await db.query.schoolReceipts.findMany({
    where: { capability: { in: [saveRoom.name, saveSheet.name] }, outcome: "held" },
  });

  const sheets = rows.filter((row) => {
    const held = readHeldChange(row);
    return held?.kind === "sheet" && theirs.has(held.sent.enrollmentId);
  });

  await deleteHeldPictures(db, sheets);

  const deleted = await db
    .delete(tables.schoolReceipts)
    .where(matching.schoolReceipts({ id: { in: sheets.map(({ id }) => id) } }));

  let count = deleted.rowCount ?? 0;

  for (const row of rows) {
    const held = readHeldChange(row);

    if (
      held?.kind === "room" &&
      held.sent.asked.some(({ answers }) => answers.some((one) => theirs.has(one.enrollmentId)))
    ) {
      const { asked, teams } = held.sent;

      const sent = {
        ...held.sent,
        asked: asked.map((question) => ({
          ...question,
          answers: question.answers.filter((one) => !theirs.has(one.enrollmentId)),
        })),
        teams: teams.map((team) => team.filter((id) => !theirs.has(id))),
      };

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .update(tables.schoolReceipts)
        .set({ asked: seal(JSON.stringify({ sent })) })
        .where(eq(tables.schoolReceipts.id, row.id))
        .returning({ id: tables.schoolReceipts.id })
        .then(foundRow);

      count += 1;
    }
  }

  return { count };
}
