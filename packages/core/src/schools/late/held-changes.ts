import "server-only";
import { type SchoolReceipt } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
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

type HeldRow = Pick<SchoolReceipt, "asked" | "capability" | "personId">;

/** Null for one whose sender says somebody else did it, which is nobody's to keep, or that no longer fits. */
export function readHeldChange({ asked, capability, personId }: HeldRow): HeldChange | null {
  const { sent } = z.object({ sent: z.unknown() }).parse(JSON.parse(unseal(asked ?? "")));
  const kind = Object.entries(LATE_CHANGES).find(([, { name }]) => name === capability)?.[0];
  const { data: held } = heldSchema.safeParse({ kind, sent });
  return held?.sent.by === personId ? held : null;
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

  const works = await db.work.findMany({
    select: { fileUrls: true },
    where: { fileUrls: { hasSome: paths } },
  });

  const inWork = new Set(works.flatMap(({ fileUrls }) => fileUrls));

  await deleteSchoolFiles({
    paths: paths.filter((path) => !inWork.has(path)),
    schoolId: first.schoolId,
  });
}
