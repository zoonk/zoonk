import "server-only";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { changeSchool, mayChangeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { workInSchool } from "../access/work-in-school";
import { readTheirAreas } from "../day/their-subjects";
import { readName } from "../places/read-name";
import { readClassTerm } from "./read-class-term";
import {
  type ActivityRow,
  type PieceRow,
  type SkillRow,
  type StudentRow,
  listActivities,
  listClassSkills,
  listPieces,
  listStudentSkills,
} from "./report-rows";

export const askedClassReportSchema = z.strictObject({
  classId: uuidSchema(),
  subjectId: uuidSchema().nullable(),
  termKey: z.string(),
});

type Asked = z.output<typeof askedClassReportSchema>;

/** A class's term as a file, each student by name, for whoever gives the class work. Taking it is in the history. */
export const exportClassReport = defineSchoolChange({
  area: "work",
  inClosedYear: true,
  input: askedClassReportSchema,
  name: "exportClassReport",
  // It has every student by name, as what the office takes out does.
  needsSecondStep: () => true,
  output: z.object({
    schoolId: z.string(),
    schoolName: z.string(),
    /** Of these, the ones whose students' skills they may see. */
    skillsOfIds: z.array(z.string()),
    /** The class's subjects that are theirs to give work in. */
    subjectIds: z.array(z.string()),
    takenOn: z.string(),
    teaches: z.boolean(),
  }),
  run: async ({ actor, db, may, now, school, teaches }, { classId, subjectId, termKey }) => {
    const { personId } = actor;
    const inArea = await readTheirAreas({ classId, db, now, personId, school });
    const isTheirs = inArea({ action: "change", area: "work" });
    const seesSkillsOf = inArea({ area: "learning" });
    const subjects = await db.query.classSubjects.findMany({ where: { classId } });

    const subjectIds = subjects
      .filter(({ id }) => isTheirs(id) && (!subjectId || id === subjectId))
      .map(({ id }) => id);

    if (subjectIds.length === 0 || !may("see", "people")) {
      return refuse("nothing");
    }

    return {
      after: { termKey },
      before: null,
      output: {
        schoolId: school.id,
        schoolName: school.name,
        skillsOfIds: subjectIds.filter((id) => seesSkillsOf(id)),
        subjectIds,
        takenOn: getIsoDay({ now, timeZone: school.timeZone }),
        teaches,
      },
    };
  },
  target: ({ classId }) => ({ class: classId }),
});

export type ClassFile = {
  activities: ActivityRow[];
  name: string;
  schoolName: string;
  skills: SkillRow[];
  studentSkills: StudentRow[];
  takenOn: string;
  term: string;
  /** How many took part in any of it, of how many in the class. */
  took: { done: number; of: number };
  use: PieceRow[];
};

/** Asked before the download starts, which can't stop to ask who they are. */
export function mayTakeClassReport(asked: Asked): Promise<SchoolAnswer<unknown>> {
  return mayChangeSchool(exportClassReport, asked);
}

/** Written down first, then read as that person reads it. */
export async function takeClassReport({
  language,
  ...asked
}: Asked & { language: string }): Promise<SchoolAnswer<ClassFile>> {
  const answer = await changeSchool(exportClassReport, asked);

  if (answer.status !== "ready") {
    return answer;
  }

  const { schoolId, schoolName, skillsOfIds, subjectIds, takenOn, teaches } = answer.data;

  const term = await workInSchool(schoolId, ({ db, school }) =>
    readClassTerm({
      classId: asked.classId,
      db,
      isTheirs: (id) => subjectIds.includes(id),
      now: new Date(),
      school,
      seesSkillsOf: (id) => skillsOfIds.includes(id),
      subjectId: asked.subjectId,
      teaches,
      termKey: asked.termKey,
      withScores: true,
    }),
  );

  if (!term) {
    return { status: "notFound" };
  }

  const [activities, skills, studentSkills, use] = await Promise.all([
    listActivities(term, language),
    listClassSkills(term, language),
    listStudentSkills(term, language),
    listPieces(term, language),
  ]);

  return {
    data: {
      activities,
      name: term.className,
      schoolName,
      skills,
      studentSkills,
      takenOn,
      term: readName({ language, languages: term.languages, name: term.term.name }),
      took: {
        done: new Set(term.pieces.flatMap(({ doneIds }) => doneIds)).size,
        of: term.students.length,
      },
      use,
    },
    status: "ready",
  };
}
