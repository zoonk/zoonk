import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { inClassNow, listClassmates } from "../attendance/expected-students";
import {
  findTodaysAttendance,
  readTodaysRolls,
  todaysAttendanceSchema,
} from "../attendance/todays-attendance";
import { subjectGradesSchema } from "../classes/class-shape";
import { nameCourses } from "../classes/name-courses";
import { nameTeachers } from "../classes/name-teachers";
import { localizedSchema } from "../places/place-schema";
import { orderSubjects } from "../places/subject-order";
import { yearRulesSchema } from "../places/year-schema";
import { hasLessons } from "../plans/school-plan";
import { liveRole } from "../roles/role-rules";
import { hasToAsk } from "../room/has-to-ask";
import { hasFamilies } from "../schools/has-families";
import { isToolOn } from "../settings/tools";
import { findEarlyWriting } from "../writing/early-class";
import { isEarlyWriter } from "../writing/early-writing";
import { readAlerts } from "./read-alerts";
import { isTaughtBy } from "./taught-subjects";
import { readTheirAreas } from "./their-subjects";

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
  /** The attendance that's on, or was last. Null on a day without classes, and for whoever may not read it. */
  attendance: todaysAttendanceSchema.nullable(),
  /** False at a university, where nobody writes to a family. */
  hasFamilies: z.boolean(),
  /** The school has our lessons, and all that comes with them. */
  hasLessons: z.boolean(),
  id: z.string(),
  languages: z.array(z.string()),
  /** Some of its children are learning to write, and this person sees how each one does. */
  learnsToWrite: z.boolean(),
  may: z.object({
    /** Only with somebody to ask and something to ask it about. */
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
  /** The subjects this person teaches here, or all of them. Somebody with two jobs may do more in one than in another. */
  subjects: z.array(
    z.object({
      /** Whether the class was given any work in it, so there may be something to see. */
      hasWork: z.boolean(),
      id: z.string(),
      /** A language course, practiced by the minute, each student at their own place. */
      isLanguage: z.boolean(),
      key: z.string(),
      mayGiveWork: z.boolean(),
      maySeeMarks: z.boolean(),
      name: localizedSchema,
    }),
  ),
  /** Every subject of the class, with whoever teaches it. */
  taught: z.array(
    z.object({
      id: z.string(),
      /** Whether the person asking teaches it. */
      isMine: z.boolean(),
      key: z.string(),
      name: localizedSchema,
      /** Null while nobody does. */
      teachers: z.string().nullable(),
    }),
  ),
  yearIsClosed: z.boolean(),
});
export type SeenClass = z.output<typeof classSchema>;

/** A class and its students today, in the order the school keeps them. */
export const seeClass = defineSchoolRead({
  area: "classes",
  complete: async (seen) => {
    const [subjects, taught] = await Promise.all([
      nameCourses(seen.subjects),
      nameCourses(seen.taught),
    ]);

    return { ...seen, subjects, taught };
  },
  input: z.strictObject({ classId: uuidSchema() }),
  isOnPhone: true,
  name: "seeClass",
  output: classSchema,
  run: async ({ actor, db, may, now, school }, { classId }) => {
    const roles = { where: liveRole(now), with: { person: true } } as const;

    const row = foundRow(
      await db.query.schoolClasses.findFirst({
        where: { id: classId },
        with: {
          roles,
          subjects: {
            orderBy: { id: "asc" },
            with: {
              assignments: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } },
              roles,
            },
          },
          year: true,
        },
      }),
    );

    const rules = yearRulesSchema.parse(row.year.rules);
    const { languages, subjects } = rules;
    const names = new Map(subjects.map(({ key, name }) => [key, name]));
    const isClosed = row.year.state === "closed";

    // None needs another, so they share a trip.
    const [theirs, students, rolls] = await Promise.all([
      readTheirAreas({ classId, db, now, personId: actor.personId, school }),
      listClassmates({
        db,
        school,
        where: inClassNow({ classId, now, timeZone: school.timeZone, year: row.year }),
      }),
      may("see", "attendance")
        ? readTodaysRolls({ classId, db, now, timeZone: school.timeZone })
        : [],
    ]);

    const hasMarks = isToolOn({ settings: school.settings, tool: "marks" });
    const [isTheirs, isMarked] = [theirs({ area: "classes" }), theirs({ area: "marks" })];
    const isGiven = theirs({ action: "change", area: "work" });
    const isTaught = theirs({ action: "change", area: "teaching" });

    const ages = new Map(
      rules.stages.flatMap((stage) => stage.grades).map(({ age, key }) => [key, age ?? null]),
    );

    const inOrder = orderSubjects(row.subjects, rules);
    const nameOf = (key: string) => names.get(key) ?? { en: key };

    const own = inOrder
      .filter(({ id }) => isTheirs(id))
      .map(({ assignments, grades, id, subjectKey }) => ({
        hasWork: assignments.length > 0,
        id,
        isLanguage: subjectGradesSchema.parse(grades).some(({ language }) => language),
        key: subjectKey,
        mayGiveWork: !isClosed && may("change", "work") && isGiven(id),
        maySeeMarks: hasMarks && may("see", "marks") && isMarked(id),
        name: nameOf(subjectKey),
      }));

    const seeMarks = own.some(({ maySeeMarks }) => maySeeMarks);
    const isMe = ({ personId }: { personId: string }) => personId === actor.personId;

    const alerts = await readAlerts({ db, personIds: students.map(({ personId }) => personId) });

    return {
      attendance: may("see", "attendance")
        ? findTodaysAttendance({
            gradeKeys: row.gradeKeys,
            isTheirs: theirs({ area: "attendance" }),
            now,
            rolls,
            rules,
            subjects: row.subjects,
            timeZone: school.timeZone,
          })
        : null,
      hasFamilies: hasFamilies(school),
      hasLessons: hasLessons(school.plan),
      id: classId,
      languages,
      learnsToWrite:
        hasLessons(school.plan) &&
        may("see", "work") &&
        students.some(({ gradeKey }) => isEarlyWriter(ages.get(gradeKey) ?? null)) &&
        findEarlyWriting({
          isTheirs: theirs({ area: "work" }),
          rules,
          school,
          subjects: row.subjects,
        }) !== null,
      may: {
        askRoom:
          !isClosed &&
          hasLessons(school.plan) &&
          may("change", "teaching") &&
          students.length > 0 &&
          (await hasToAsk({
            classId,
            db,
            gradeKeys: row.gradeKeys,
            rules,
            subjects: inOrder.filter(({ id }) => isTaught(id)),
          })),
        changeClass: !isClosed && may("change", "classes"),
        giveWork: own.some(({ mayGiveWork }) => mayGiveWork),
        plan: !isClosed && may("change", "teaching"),
        seeAttendance: may("see", "attendance"),
        seeKeys: !isClosed && may("see", "keys"),
        seeLearning: hasLessons(school.plan) && may("see", "learning"),
        seeMarks,
        seePapers: seeMarks && isMarked(""),
        seeWork: may("see", "work"),
        writeFamilies: !isClosed && school.keepsRecords && may("change", "messages"),
      },
      name: row.name,
      schoolId: school.id,
      students: students.map((student) => ({
        ...student,
        alerts: alerts.get(student.personId) ?? [],
      })),
      subjects: own,
      taught: inOrder.map(({ id, roles: ofSubject, subjectKey }) => ({
        id,
        isMine: isTaughtBy({
          classRoles: row.roles,
          isMe,
          isSolo: school.kind === "solo",
          subjectRoles: ofSubject,
        }),
        key: subjectKey,
        name: nameOf(subjectKey),
        teachers: nameTeachers({ ofClass: row.roles, ofSubject }),
      })),
      yearIsClosed: isClosed,
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
