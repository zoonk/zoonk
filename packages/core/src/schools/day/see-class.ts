import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { inClassNow, listClassmates } from "../attendance/expected-students";
import { nameCourses } from "../classes/name-courses";
import { listNoteKinds } from "../notes/note-kinds";
import { isForGrownUps } from "../places/grown-ups";
import { localizedSchema } from "../places/place-schema";
import { orderSubjects } from "../places/subject-order";
import { yearRulesSchema } from "../places/year-schema";
import { hasLessons } from "../plans/school-plan";
import { isToolOn } from "../settings/tools";
import { readAlerts } from "./read-alerts";
import { readTheirSubjects } from "./their-subjects";

export const shownNameSchema = z
  .object({
    full: z.string(),
    initials: z.string(),
    /** All a phone may keep of it for later: the first name, with what tells two apart. */
    kept: z.string(),
    short: z.string(),
  })
  .meta({ id: "ShownName" });

const classSchema = z.object({
  /** False at a university, where nobody writes to a family. */
  hasFamilies: z.boolean(),
  /** The school has our lessons, and all that comes with them. */
  hasLessons: z.boolean(),
  id: z.string(),
  languages: z.array(z.string()),
  may: z.object({
    askRoom: z.boolean(),
    changeClass: z.boolean(),
    giveWork: z.boolean(),
    plan: z.boolean(),
    seeAttendance: z.boolean(),
    seeKeys: z.boolean(),
    seeLearning: z.boolean(),
    seeMarks: z.boolean(),
    /** Every subject's marks at once, and what's printed from them. */
    seePapers: z.boolean(),
    seeWork: z.boolean(),
    /** To the families of this class, where the school keeps who they are. */
    writeFamilies: z.boolean(),
  }),
  name: z.string(),
  /** What a quick note can say here. Empty for someone who writes none. */
  noteKinds: z.array(
    z.object({ isSerious: z.boolean(), key: z.string(), name: z.string().nullable() }),
  ),
  schoolId: z.string(),
  students: z.array(
    z.object({
      /** What everyone with them must know, such as an allergy. */
      alerts: z.array(z.string()),
      enrollmentId: z.string(),
      name: shownNameSchema,
      number: z.int().nullable(),
      personId: z.string(),
    }),
  ),
  /** The subjects this person teaches here, or all of them. */
  subjects: z.array(
    z.object({
      /** Whether the class was given any work in it, so there may be something to see. */
      hasWork: z.boolean(),
      id: z.string(),
      key: z.string(),
      name: localizedSchema,
    }),
  ),
  yearIsClosed: z.boolean(),
});
export type SeenClass = z.output<typeof classSchema>;

/** A class and its students today, in the order the school keeps them. */
export const seeClass = defineSchoolRead({
  area: "classes",
  complete: async (seen) => ({ ...seen, subjects: await nameCourses(seen.subjects) }),
  input: z.strictObject({ classId: uuidSchema() }),
  isOnPhone: true,
  name: "seeClass",
  output: classSchema,
  run: async ({ actor, db, may, now, school }, { classId }) => {
    const row = foundRow(
      await db.query.schoolClasses.findFirst({
        where: { id: classId },
        with: {
          subjects: {
            orderBy: { id: "asc" },
            with: { assignments: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } } },
          },
          year: true,
        },
      }),
    );

    const rules = yearRulesSchema.parse(row.year.rules);
    const { languages, subjects } = rules;
    const names = new Map(subjects.map(({ key, name }) => [key, name]));
    const asked = { classId, db, now, personId: actor.personId, school };
    const isClosed = row.year.state === "closed";

    const seeMarks = may("see", "marks") && isToolOn({ settings: school.settings, tool: "marks" });

    // None needs another, so they share a trip.
    const [isTheirs, marksAre, students] = await Promise.all([
      readTheirSubjects({ ...asked, area: "classes" }),
      readTheirSubjects({ ...asked, area: "marks" }),
      listClassmates({
        db,
        school,
        where: inClassNow({ classId, now, timeZone: school.timeZone, year: row.year }),
      }),
    ]);

    const alerts = await readAlerts({ db, personIds: students.map(({ personId }) => personId) });

    return {
      hasFamilies: !isForGrownUps(school.settings.place),
      hasLessons: hasLessons(school.plan),
      id: classId,
      languages,
      may: {
        askRoom: !isClosed && hasLessons(school.plan) && may("change", "teaching"),
        changeClass: !isClosed && may("change", "classes"),
        giveWork: !isClosed && may("change", "work"),
        plan: !isClosed && may("change", "teaching"),
        seeAttendance: may("see", "attendance"),
        seeKeys: !isClosed && may("see", "keys"),
        seeLearning: hasLessons(school.plan) && may("see", "learning"),
        seeMarks,
        seePapers: seeMarks && marksAre(""),
        seeWork: may("see", "work"),
        writeFamilies: !isClosed && school.keepsRecords && may("change", "messages"),
      },
      name: row.name,
      noteKinds: !isClosed && may("change", "notes") ? listNoteKinds(school.settings) : [],
      schoolId: school.id,
      students: students.map((student) => ({
        ...student,
        alerts: alerts.get(student.personId) ?? [],
      })),
      subjects: orderSubjects(row.subjects, rules)
        .filter(({ id }) => isTheirs(id))
        .map(({ assignments, id, subjectKey }) => ({
          hasWork: assignments.length > 0,
          id,
          key: subjectKey,
          name: names.get(subjectKey) ?? { en: subjectKey },
        })),
      yearIsClosed: isClosed,
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
