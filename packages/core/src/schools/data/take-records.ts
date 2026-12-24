import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readPrivateFile } from "../../files/read-stored-file";
import { SCHOOL_AREAS, type SchoolArea } from "../access/areas";
import { defineSchoolChange } from "../access/define-school-capability";
import { changeSchool, mayChangeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { toFullName } from "../keys/key-students";
import { readStudents } from "./read-students";
import { listTablesLeftOut, readTables } from "./read-tables";

const AREAS = Object.keys(SCHOOL_AREAS).filter((area): area is SchoolArea => area in SCHOOL_AREAS);

const about = {
  input: z.strictObject({ personId: uuidSchema(), schoolId: uuidSchema() }),
  output: z.object({ areas: z.array(z.enum(AREAS)), name: z.string() }),
};

/**
 * Everything the school has, or what this person may see of it. It changes nothing, and taking it is in the
 * history, as any export.
 */
export const takeSchoolRecords = defineSchoolChange({
  area: "exports",
  input: about.input.omit({ personId: true }),
  name: "takeSchoolRecords",
  output: about.output,
  run: async ({ may, school }) => ({
    after: { taken: "everything" },
    before: null,
    output: { areas: AREAS.filter((area) => may("see", area)), name: school.name },
  }),
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** One child's, for the family that asked. */
export const takeChildRecords = defineSchoolChange({
  area: "exports",
  input: about.input.omit({ schoolId: true }),
  name: "takeChildRecords",
  output: about.output.extend({ schoolId: uuidSchema() }),
  run: async ({ db, may, school }, { personId }) => {
    const person = await db.schoolPerson.findUniqueOrThrow({ where: { id: personId } });

    return {
      after: { taken: "child" },
      before: null,
      output: {
        areas: AREAS.filter((area) => may("see", area)),
        name: toFullName(person),
        schoolId: school.id,
      },
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

type Records = {
  /** The child, or the school. */
  name: string;
  /** Null for one that isn't there anymore. */
  readFile: (pathname: string) => Promise<Uint8Array | null>;
  students: ReturnType<typeof readStudents>;
  tables: ReturnType<typeof readTables>;
  /** Tables of areas they can't open, so somebody else has to take those. */
  tablesLeftOut: ReturnType<typeof listTablesLeftOut>;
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
): Promise<SchoolAnswer<{ areas: SchoolArea[]; name: string; schoolId: string }>> {
  if ("personId" in whose) {
    return changeSchool(takeChildRecords, whose);
  }

  const answer = await changeSchool(takeSchoolRecords, whose);

  return answer.status === "ready"
    ? { data: { ...answer.data, schoolId: whose.schoolId }, status: "ready" }
    : answer;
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

  const { areas, name, schoolId } = answer.data;
  const asked = { areas, personId: "personId" in whose ? whose.personId : null, schoolId };

  return {
    data: {
      name,
      readFile: async (pathname) => {
        const { data } = pathname.startsWith(`schools/${schoolId}/`)
          ? await safeAsync(() => readPrivateFile(pathname))
          : { data: null };

        return data && data.data;
      },
      students: readStudents({ asked, language }),
      tables: readTables(asked),
      tablesLeftOut: "personId" in whose ? [] : listTablesLeftOut(asked),
    },
    status: "ready",
  };
}
