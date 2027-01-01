import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay, openOn, pickPlacesNow } from "../access/school-day";
import { byClassAndName } from "../classes/class-order";
import { getFullName, getInitials } from "../day/shown-name";
import { findPlace } from "../places/find-place";
import { listRunningTries } from "../tests/list-running-tries";
import { countSkills, countStudentsOfSkill } from "./count-results";
import { POINT_COLUMNS, pointSchema, pointsBetween, toWritingPoints } from "./read-points";
import { readResultsYear } from "./see-results";
import { FEWEST_STUDENTS } from "./small-groups";
import { readSquareMarks, squareMarksSchema, studentRowSchema } from "./square-marks";

const square = z.strictObject({
  gradeKey: z.string().min(1),
  schoolId: uuidSchema(),
  subjectKey: z.string().min(1),
  termKey: z.string().nullable(),
});

const MOST_SKILLS = 40;

/** What a grade was asked in one subject in a term, the least known first, since that's what to teach again. */
export const seeResultSkills = defineSchoolRead({
  area: "results",
  complete: async ({ skills, ...seen }) => {
    const ids = toIdKey(skills.map(({ skillId }) => skillId));
    const [rows, pictures] = await Promise.all([getSkillNameRows(ids), listSkillPictures(ids)]);
    const names = new Map(rows.map(({ id, name }) => [id, name]));

    return {
      ...seen,
      skills: skills.flatMap((skill) => {
        const name = names.get(skill.skillId);
        return name ? [{ ...skill, name, picture: pictures.get(skill.skillId) ?? null }] : [];
      }),
    };
  },
  input: square,
  name: "seeResultSkills",
  output: z.object({
    /** Whether this person may also see who. */
    canSeeStudents: z.boolean(),
    /** What teachers closed there. Null while there's none, and where marks are words or levels. */
    marks: squareMarksSchema.nullable(),
    /** How they write, point by point. */
    points: z.array(pointSchema),
    skills: z.array(
      z.object({
        name: z.string(),
        /** Of a lesson that teaches it. */
        picture: lessonIconSchema,
        share: z.number(),
        skillId: z.string(),
        students: z.int(),
      }),
    ),
  }),
  run: async ({ db, may, now, school }, { gradeKey, subjectKey, termKey }) => {
    const year = await readResultsYear({ db, now, school });
    const term = year?.terms.find(({ key }) => key === termKey) ?? year?.terms.at(-1);

    const rows =
      year && term
        ? await countSkills(db, {
            gradeKey,
            now,
            subjectKey,
            term,
            timeZone: school.timeZone,
            yearId: year.id,
          })
        : [];

    const written = term
      ? await db.query.resultTallies.findMany({
          columns: POINT_COLUMNS,
          where: {
            ...pointsBetween({ from: parseIsoDay(term.starts), to: parseIsoDay(term.ends) }),
            gradeKey,
            subjectKey,
          },
        })
      : [];

    return {
      canSeeStudents: may("see", "learning") && may("see", "people"),
      marks:
        year && term
          ? await readSquareMarks({
              canSeeStudents: may("see", "marks") && may("see", "people"),
              db,
              gradeKey,
              subjectKey,
              termKey: term.key,
              year,
            })
          : null,
      points: toWritingPoints(written, {
        places: [findPlace({ changes: school.settings.place, code: school.place })],
      }),
      skills: rows
        .filter(({ students }) => students >= FEWEST_STUDENTS)
        .map(({ count, right, skillId, students }) => ({
          name: "",
          picture: null,
          share: right / count,
          skillId,
          students,
        }))
        .toSorted((a, b) => a.share - b.share || a.skillId.localeCompare(b.skillId))
        .slice(0, MOST_SKILLS),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Two answers say more than one, and half of them wrong is somebody who needs a hand. */
const FEWEST_ANSWERS = 2;

/**
 * Who got at least half of a skill's questions wrong this term, by class and name. There's no number beside
 * anybody, since it's a list of whom to help and never an order of who's worst.
 */
export const seeStuckStudents = defineSchoolRead({
  area: "learning",
  input: square.extend({ skillId: uuidSchema() }),
  name: "seeStuckStudents",
  needsLessons: true,
  output: z.object({ students: z.array(studentRowSchema.extend({ classId: z.string() })) }),
  run: async ({ db, may, now, school }, { gradeKey, skillId, subjectKey, termKey }) => {
    const year = await readResultsYear({ db, now, school });
    const term = year?.terms.find(({ key }) => key === termKey) ?? year?.terms.at(-1);

    if (!year || !term || !may("see", "people")) {
      return { students: [] };
    }

    const running = await listRunningTries({
      db,
      now,
      school,
      teaches: false,
      where: { classSubject: { schoolClass: { yearId: year.id }, subjectKey } },
    });

    const rows = await countStudentsOfSkill(db, {
      gradeKey,
      now,
      running,
      skillId,
      subjectKey,
      term,
      timeZone: school.timeZone,
      yearId: year.id,
    });

    const stuck = rows.filter(({ count, right }) => count >= FEWEST_ANSWERS && right * 2 <= count);

    const enrollments = await db.query.enrollments.findMany({
      where: {
        AND: [openOn({ now, schools: [school] })],
        kind: "main",
        personId: { in: stuck.map(({ personId }) => personId) },
      },
      with: { person: true, schoolClass: { columns: { id: true, name: true } } },
    });

    const day = getSchoolDay({ now, timeZone: school.timeZone });

    return {
      students: pickPlacesNow(enrollments, day)
        .map(({ person, personId, schoolClass }) => ({
          classId: schoolClass.id,
          className: schoolClass.name,
          initials: getInitials(person),
          name: getFullName(person),
          personId,
        }))
        .toSorted((a, b) => byClassAndName(a, b)),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
