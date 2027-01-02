"use server";

import { canChangeRules } from "@/lib/can-open";
import { guessSheetColumns } from "@zoonk/core/schools/curricula/guess-sheet-columns";
import { readList } from "@zoonk/core/schools/imports/read-list";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

/** A curriculum's statement runs to a few sentences. */
const LONGEST_STATEMENT = 2000;

/** The rows of a file someone who runs this school picked, with our guess at its columns. Nothing is kept. */
export async function readSheetAction(schoolId: Unchecked<string>, file: Unchecked<File>) {
  if (!isUuid(schoolId) || !(file instanceof File)) {
    return { status: "unknown" as const };
  }

  if (!canChangeRules(await getMyAreas({ schoolId }))) {
    return { status: "unknown" as const };
  }

  const read = await readList(
    { bytes: new Uint8Array(await file.arrayBuffer()), type: file.type },
    LONGEST_STATEMENT,
  );

  if (read.status !== "read") {
    return { status: read.status };
  }

  const [headings = [], ...rows] = read.sheets.flatMap((sheet) => sheet.rows);

  return {
    columns: guessSheetColumns([headings, ...rows]),
    headings,
    rows,
    status: "ready" as const,
  };
}
