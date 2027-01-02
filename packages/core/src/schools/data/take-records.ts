import "server-only";
import { foundRow } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readPrivateFile } from "../../files/read-stored-file";
import { defineSchoolChange } from "../access/define-school-capability";
import { changeSchool, mayChangeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { getFullName } from "../day/shown-name";
import { keepRequest } from "./keep-request";
import { readStudents } from "./read-students";
import { readTables } from "./read-tables";
import { PRIVATE_TABLES } from "./record-tables";
import { getSchoolFolder, listSchoolFiles } from "./school-files";

/**
 * Everything the school has, what few people may open there included, since the school has to answer the law
 * or a complaint about it. It changes nothing, and the history says it was taken.
 */
export const takeSchoolRecords = defineSchoolChange({
  area: "exports",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "takeSchoolRecords",
  output: z.object({ name: z.string(), takenOn: z.string() }),
  run: async ({ now, school }) => ({
    after: { alsoPrivate: PRIVATE_TABLES.join(", ") },
    before: null,
    output: { name: school.name, takenOn: getIsoDay({ now, timeZone: school.timeZone }) },
  }),
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** One child's, for the family that asked: only what it may read here already. */
export const takeChildRecords = defineSchoolChange({
  area: "exports",
  input: z.strictObject({ personId: uuidSchema() }),
  name: "takeChildRecords",
  output: z.object({ name: z.string(), schoolId: uuidSchema(), takenOn: z.string() }),
  run: async ({ db, now, school }, { personId }) => {
    const person = foundRow(await db.query.schoolPeople.findFirst({ where: { id: personId } }));

    return {
      after: { for: "family" },
      before: null,
      output: {
        name: getFullName(person),
        schoolId: school.id,
        takenOn: getIsoDay({ now, timeZone: school.timeZone }),
      },
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

export type Records = {
  /** Everything anyone sent, by its path. Null for one child's, whose page names its own. */
  files: ReturnType<typeof listSchoolFiles> | null;
  /** The child, or the school. */
  name: string;
  /** Null for one that isn't there anymore. */
  readFile: (pathname: string) => Promise<Uint8Array | null>;
  students: ReturnType<typeof readStudents>;
  /** Null for one child's: a table holds words between adults, and marks nobody shared yet. */
  tables: ReturnType<typeof readTables> | null;
  /** The day by the school's own clock. */
  takenOn: string;
};

type Whose = { personId: string } | { schoolId: string };

/** Asked before the download starts, which can't stop to ask who they are. */
export function mayTakeRecords(whose: Whose): Promise<SchoolAnswer<unknown>> {
  return "personId" in whose
    ? mayChangeSchool(takeChildRecords, whose)
    : mayChangeSchool(takeSchoolRecords, whose);
}

async function openRecords(
  whose: Whose,
): Promise<SchoolAnswer<{ name: string; schoolId: string; takenOn: string }>> {
  if ("personId" in whose) {
    return changeSchool(takeChildRecords, whose);
  }

  const answer = await changeSchool(takeSchoolRecords, whose);

  return answer.status === "ready"
    ? { data: { ...answer.data, ...whose }, status: "ready" }
    : answer;
}

/** Only the school's own files, whatever path a record names. */
async function readOwnFile(pathname: string, schoolId: string): Promise<Uint8Array | null> {
  if (!pathname.startsWith(getSchoolFolder(schoolId))) {
    return null;
  }

  const { data, error } = await safeAsync(() => readPrivateFile(pathname));

  if (error) {
    // The rest still goes: one file the store lost can't keep a school from its records.
    reportFailure("A school's file wasn't in its download", { error, key: pathname });
  }

  return data?.data ?? null;
}

/** Checked and written down once, then read a little at a time while it downloads. */
export async function takeRecords({
  language,
  whose,
}: {
  language: string;
  whose: Whose;
}): Promise<SchoolAnswer<Records>> {
  const answer = await openRecords(whose);

  if (answer.status !== "ready") {
    return answer;
  }

  const { name, schoolId, takenOn } = answer.data;
  const personId = "personId" in whose ? whose.personId : null;

  return {
    data: {
      files: personId ? null : listSchoolFiles(getSchoolFolder(schoolId)),
      name,
      readFile: (pathname) => readOwnFile(pathname, schoolId),
      students: keepRequest(readStudents({ asked: { personId, schoolId }, language })),
      tables: personId ? null : keepRequest(readTables(schoolId)),
      takenOn,
    },
    status: "ready",
  };
}
