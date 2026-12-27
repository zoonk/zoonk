import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { getSchoolCaller } from "../access/who";
import { findPlace } from "../places/find-place";
import { askOddHeadings } from "./ask-odd-headings";
import { fillImport, startImport } from "./import-capabilities";
import { keepNeeded } from "./keep-needed";
import { NO_ANSWERS } from "./list-contract";
import { type ReadList, readList, readListText } from "./read-list";
import { understandList } from "./understand-list";

export const MAX_LIST_BYTES = 10_000_000;

const MAX_FILE_NAME = 200;

type Source = { bytes: Uint8Array; name: string; type: string } | { text: string };

type BroughtList =
  | { importId: string; status: "ready" }
  /** Read, and nobody's name was found in it. */
  | { status: "nobody" }
  | Exclude<ReadList, { status: "read" }>
  | Exclude<SchoolAnswer<never>, { status: "ready" }>;

/**
 * Reads a school's list and keeps what it needs of it, for someone who may bring people there. Nobody is
 * added until they say so. A model sees headings only, never a name.
 */
export async function bringList({
  schoolId,
  source,
}: {
  schoolId: string;
  source: Source;
}): Promise<BroughtList> {
  const fileName = "name" in source ? source.name.slice(0, MAX_FILE_NAME) : "";

  const [caller, started] = await Promise.all([
    getSchoolCaller(),
    changeSchool(startImport, { fileName, schoolId }),
  ]);

  if (started.status !== "ready" || caller?.kind !== "adult") {
    return started.status === "ready" ? { status: "signedOut" } : started;
  }

  const read =
    "text" in source ? readListText(source.text.slice(0, MAX_LIST_BYTES)) : await readList(source);

  if (read.status !== "read") {
    return read;
  }

  const { importId, keepsRecords, settings } = started.data;
  const place = findPlace({ changes: settings, code: started.data.place });
  const { sheets } = read;
  const chosen = await askOddHeadings({ place, schoolId, sheets, userId: caller.userId });

  const { classes, doubts, staff, students } = understandList({
    answers: NO_ANSWERS,
    chosen,
    place,
    sheets,
    today: toIsoDay(new Date()),
  });

  if (students.length + staff.length + doubts.rows.length === 0 && classes.length === 0) {
    return { status: "nobody" };
  }

  const filled = await changeSchool(fillImport, {
    chosen,
    importId,
    schoolId,
    ...keepNeeded({ chosen, keepsRecords, place, sheets }),
  });

  return filled.status === "ready" ? { importId, status: "ready" } : filled;
}
