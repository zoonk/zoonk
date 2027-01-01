import "server-only";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { changeSchool, mayChangeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { keepRequest } from "../data/keep-request";
import { readName } from "../places/read-name";
import {
  type ActivityRow,
  type StudentRow,
  listActivities,
  listStudentSkills,
} from "./report-rows";
import {
  type ClassRow,
  type GradeSkillRow,
  type UseMonthRow,
  readBoth,
  readClasses,
  readGradeSkills,
  readUseRows,
  toClassRows,
} from "./school-rows";
import { readResultsYear } from "./see-results";

export const askedSchoolReportSchema = z.strictObject({
  schoolId: uuidSchema(),
  termKey: z.string().nullable(),
});

type Asked = z.output<typeof askedSchoolReportSchema>;

/**
 * A school's results as a file, by grade and by class and with nobody's name in those. Each student is in it only for
 * whoever takes the school's records. Taking it is in the history.
 */
export const exportResults = defineSchoolChange({
  area: "results",
  input: askedSchoolReportSchema,
  name: "exportResults",
  // It may have every student of the school in it.
  needsSecondStep: () => true,
  output: z.object({
    hasStudents: z.boolean(),
    schoolName: z.string(),
    takenOn: z.string(),
    yearId: z.string(),
  }),
  run: async ({ db, may, now, school }, { termKey }) => {
    const year = school.kind === "network" ? null : await readResultsYear({ db, now, school });

    if (!year) {
      return refuse("nothing");
    }

    const hasStudents =
      may("change", "exports") &&
      (["learning", "people", "work"] as const).every((area) => may("see", area));

    return {
      after: { hasStudents, termKey },
      before: null,
      output: {
        hasStudents,
        schoolName: school.name,
        takenOn: getIsoDay({ now, timeZone: school.timeZone }),
        yearId: year.id,
      },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

export type SchoolFile = {
  /** Null for whoever may not take each student's. */
  activities: AsyncIterable<ActivityRow[]> | null;
  classes: ClassRow[];
  name: string;
  skills: AsyncIterable<GradeSkillRow[]>;
  studentSkills: AsyncIterable<StudentRow[]> | null;
  takenOn: string;
  /** Empty before anything was answered or marked. */
  term: string;
  use: UseMonthRow[];
};

/** Asked before the download starts, which can't stop to ask who they are. */
export function mayTakeSchoolReport(asked: Asked): Promise<SchoolAnswer<unknown>> {
  return mayChangeSchool(exportResults, asked);
}

async function* mapEach<From, To>(
  from: AsyncIterable<From>,
  toRows: (one: From) => Promise<To[]>,
): AsyncGenerator<To[]> {
  for await (const one of from) {
    yield await toRows(one);
  }
}

/** Written down first, then read a class at a time while it downloads. */
export async function takeSchoolReport({
  language,
  ...asked
}: Asked & { language: string }): Promise<SchoolAnswer<SchoolFile>> {
  const answer = await changeSchool(exportResults, asked);

  if (answer.status !== "ready") {
    return answer;
  }

  const { schoolId, termKey } = asked;
  const { hasStudents, schoolName, takenOn, yearId } = answer.data;
  const now = new Date();

  const [seen, use] = await Promise.all([
    readBoth({ now, schoolId, termKey }),
    readUseRows({ now, schoolId }, language),
  ]);

  const [results] = seen;
  const ofTerm = { now, schoolId, termKey: results?.termKey ?? "", yearId };

  const term = results?.terms.find(({ key }) => key === results.termKey);

  return {
    data: {
      activities: hasStudents
        ? keepRequest(
            mapEach(readClasses({ ...ofTerm, withScores: true }), (one) =>
              listActivities(one, language),
            ),
          )
        : null,
      classes: toClassRows(seen, language),
      name: schoolName,
      skills: keepRequest(readGradeSkills(ofTerm, language)),
      studentSkills: hasStudents
        ? keepRequest(mapEach(readClasses(ofTerm), (one) => listStudentSkills(one, language)))
        : null,
      takenOn,
      term:
        results && term
          ? readName({ language, languages: results.languages, name: term.name })
          : "",
      use,
    },
    status: "ready",
  };
}
