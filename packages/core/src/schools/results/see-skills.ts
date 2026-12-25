import { sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay, openOn, pickPlacesNow } from "../access/school-day";
import { getFullName, getInitials } from "../day/shown-name";
import { getTermSpan } from "../marks/term-days";
import { countSkills } from "./count-results";
import { FEWEST_STUDENTS, readResultsYear } from "./see-results";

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
    const rows = await getSkillNameRows(toIdKey(skills.map(({ skillId }) => skillId)));
    const names = new Map(rows.map(({ id, name }) => [id, name]));

    return {
      ...seen,
      skills: skills.flatMap((skill) => {
        const name = names.get(skill.skillId);
        return name ? [{ ...skill, name }] : [];
      }),
    };
  },
  input: square,
  name: "seeResultSkills",
  output: z.object({
    /** Whether this person may also see who. */
    canSeeStudents: z.boolean(),
    skills: z.array(
      z.object({ name: z.string(), share: z.number(), skillId: z.string(), students: z.int() }),
    ),
  }),
  run: async ({ db, may, now, school }, { gradeKey, subjectKey, termKey }) => {
    const year = await readResultsYear({ db, now, school });
    const term = year?.terms.find(({ key }) => key === termKey) ?? year?.terms.at(-1);

    const rows =
      year && term
        ? await countSkills(db, {
            gradeKey,
            subjectKey,
            term,
            timeZone: school.timeZone,
            yearId: year.id,
          })
        : [];

    return {
      canSeeStudents: may("see", "learning") && may("see", "people"),
      skills: rows
        .filter(({ students }) => students >= FEWEST_STUDENTS)
        .map(({ count, right, skillId, students }) => ({
          name: "",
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

type StuckRow = { classId: string; count: number; personId: string; right: number };

/**
 * Who got at least half of a skill's questions wrong this term, by class and name. There's no number beside
 * anybody, since it's a list of whom to help and never an order of who's worst.
 */
export const seeStuckStudents = defineSchoolRead({
  area: "learning",
  input: square.extend({ skillId: uuidSchema() }),
  name: "seeStuckStudents",
  output: z.object({
    students: z.array(
      z.object({
        className: z.string(),
        initials: z.string(),
        name: z.string(),
        personId: z.string(),
      }),
    ),
  }),
  run: async ({ db, may, now, school }, { gradeKey, skillId, subjectKey, termKey }) => {
    const year = await readResultsYear({ db, now, school });
    const term = year?.terms.find(({ key }) => key === termKey) ?? year?.terms.at(-1);

    if (!year || !term || !may("see", "people")) {
      return { students: [] };
    }

    const { after, from } = getTermSpan({ term, timeZone: school.timeZone });

    const rows = (
      await db.execute<StuckRow>(sql`
      SELECT answer.person_id AS "personId", asked.class_id AS "classId", count(*)::int AS count,
        (count(*) FILTER (WHERE answer.verdict = 'right'))::int AS "right"
      FROM school_classes class
        JOIN class_subjects subject ON subject.class_id = class.id AND subject.subject_key = ${subjectKey}
        JOIN assignments asked ON asked.class_subject_id = subject.id
        JOIN work_answers answer ON answer.assignment_id = asked.id
        JOIN works work ON work.id = answer.work_id
        JOIN enrollments enrollment ON enrollment.id = work.enrollment_id
      WHERE class.year_id = ${year.id}::uuid AND enrollment.grade_key = ${gradeKey}
        AND answer.skill_id = ${skillId}::uuid AND answer.round = 1
        AND answer.verdict IN ('right', 'wrong')
        AND answer.answered_at >= ${from}::timestamp
        AND answer.answered_at < ${after}::timestamp
      GROUP BY 1, 2`)
    ).rows;

    const stuck = rows.filter(({ count, right }) => count >= FEWEST_ANSWERS && right * 2 <= count);

    const enrollments = await db.query.enrollments.findMany({
      where: {
        AND: [openOn({ now, schools: [school] })],
        kind: "main",
        personId: { in: stuck.map(({ personId }) => personId) },
      },
      with: { person: true, schoolClass: { columns: { name: true } } },
    });

    const day = getSchoolDay({ now, timeZone: school.timeZone });

    return {
      students: pickPlacesNow(enrollments, day)
        .map(({ person, personId, schoolClass }) => ({
          className: schoolClass.name,
          initials: getInitials(person),
          name: getFullName(person),
          personId,
        }))
        .toSorted(
          (a, b) =>
            a.className.localeCompare(b.className, undefined, { numeric: true }) ||
            a.name.localeCompare(b.name),
        ),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
