import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { getSchoolCaller } from "../access/who";
import { findPlace } from "../places/find-place";
import { askOddHeadings } from "./ask-odd-headings";
import { readDuolingo } from "./duolingo";
import { fillImport, startImport } from "./import-capabilities";
import { keepNeeded } from "./keep-needed";
import { NO_ANSWERS } from "./list-contract";
import { type ReadList, readList, readListText } from "./read-list";
import { understandList } from "./understand-list";

export const MAX_LIST_BYTES = 10_000_000;

const MAX_FILE_NAME = 200;

type Workbook = { bytes: Uint8Array; name: string; type: string };
type Source = Workbook | { text: string } | { files: Workbook[] };

async function readSource(source: Source): Promise<ReadList> {
  if ("text" in source) {
    return readListText(source.text.slice(0, MAX_LIST_BYTES));
  }

  if (!("files" in source)) {
    return readList(source);
  }

  if (source.files.reduce((size, file) => size + file.bytes.length, 0) > MAX_LIST_BYTES) {
    return { status: "big" };
  }

  const read = await Promise.all(source.files.map((file) => readList(file)));
  const failed = read.find((file) => file.status !== "read");

  if (failed) {
    return failed;
  }

  return {
    sheets: read.flatMap((file) => (file.status === "read" ? file.sheets : [])),
    status: "read",
  };
}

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

  const read = await readSource(source);

  if (read.status !== "read") {
    return read;
  }

  const { importId, keepsEmails, keepsRecords, settings } = started.data;
  const place = findPlace({ changes: settings, code: started.data.place });
  const duolingo = readDuolingo(read.sheets);

  if ("files" in source && !duolingo) {
    return { status: "unknown" };
  }

  if (duolingo) {
    const filled =
      duolingo.length > 0 &&
      (await changeSchool(fillImport, {
        chosen: {},
        duolingo,
        importId,
        leftOut: [],
        schoolId,
        sheets: [],
      }));

    if (!filled) {
      return { status: "nobody" };
    }

    return filled.status === "ready" ? { importId, status: "ready" } : filled;
  }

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
    ...keepNeeded({ chosen, keepsEmails, keepsRecords, place, sheets }),
  });

  return filled.status === "ready" ? { importId, status: "ready" } : filled;
}
