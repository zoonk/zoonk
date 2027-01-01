import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { workInSchool } from "../access/work-in-school";
import { byClassName } from "../classes/class-order";
import { nameCourses } from "../classes/name-courses";
import { type Followed } from "../library/skill-codes";
import { type Localized } from "../places/place-schema";
import { readName } from "../places/read-name";
import { type ClassTerm, readClassTerm } from "./read-class-term";
import { keepUsedMonths, toUse } from "./read-use";
import { type SkillRow, toCodes } from "./report-rows";
import { nameSkills } from "./see-class-report";
import { type Results, readResults, readResultsYear } from "./see-results";
import { readSchoolUse } from "./see-use";
import { FEWEST_STUDENTS } from "./small-groups";

/** One month of one grade in one subject. Null for a handful of students. */
export type UseMonthRow = {
  done: number | null;
  each: number | null;
  enrolled: number | null;
  grade: string;
  month: string;
  /** Empty for a school's own file. */
  school: string;
  share: number | null;
  students: number | null;
  subject: string;
};

export type ClassRow = {
  average: number | null;
  averageBefore: number | null;
  className: string;
  grade: string;
  right: number | null;
  rightBefore: number | null;
  students: number | null;
  subject: string;
};

export type GradeSkillRow = SkillRow & { grade: string; students: number | null };

type Named = { key: string; name: Localized };

export const toNamer =
  ({ language, languages }: { language: string; languages: string[] }) =>
  (list: readonly Named[], key: string) => {
    const found = list.find((one) => one.key === key);
    return found ? readName({ language, languages, name: found.name }) : key;
  };

/** Where a grade's subject stands in a file: in the school's own order of both. */
export const toPlaceOf =
  ({ grades, subjects }: Record<"grades" | "subjects", readonly { key: string }[]>) =>
  ({ gradeKey, subjectKey }: { gradeKey: string; subjectKey: string }) =>
    grades.findIndex(({ key }) => key === gradeKey) * subjects.length +
    subjects.findIndex(({ key }) => key === subjectKey);

/** Every class that shows a number, by both of them. */
export function toClassRows(seen: readonly Results[], language: string): ClassRow[] {
  const rows = seen.flatMap((results) => {
    const nameOf = toNamer({ language, languages: results.languages });

    return results.classes.map((one) => ({
      ...one,
      className: one.name,
      grade: nameOf(results.grades, one.gradeKey),
      measure: results.measure,
      subject: nameOf(results.subjects, one.subjectKey),
    }));
  });

  return [...Map.groupBy(rows, (row) => `${row.id}:${row.gradeKey}:${row.subjectKey}`).values()]
    .flatMap((own) => {
      const [first] = own;
      const marks = own.find(({ measure }) => measure === "marks");
      const answers = own.find(({ measure }) => measure === "answers");

      return first
        ? [
            {
              average: marks?.average ?? null,
              averageBefore: marks?.averageBefore ?? null,
              className: first.className,
              grade: first.grade,
              right: answers?.share ?? null,
              rightBefore: answers?.before ?? null,
              students: answers?.students ?? marks?.students ?? null,
              subject: first.subject,
            },
          ]
        : [];
    })
    .toSorted(
      (a, b) => byClassName(a.className, b.className) || a.subject.localeCompare(b.subject),
    );
}

export async function readUseRows(
  { now, schoolId }: { now: Date; schoolId: string },
  language: string,
): Promise<UseMonthRow[]> {
  const use = await workInSchool(schoolId, ({ db, school }) => readSchoolUse({ db, now, school }));

  if (!use) {
    return [];
  }

  const { rows, rules } = use;
  const nameOf = toNamer({ language, languages: rules.languages });

  const subjects = await nameCourses([
    ...rules.subjects,
    ...rows.map(({ subjectKey }) => ({ key: subjectKey, name: { en: subjectKey } })),
  ]);

  const grades = rules.stages.flatMap((stage) => stage.grades);
  const placeOf = toPlaceOf({ grades, subjects });

  return keepUsedMonths(rows.toSorted((a, b) => placeOf(a) - placeOf(b))).map((row) => ({
    ...toUseRow(row),
    grade: nameOf(grades, row.gradeKey),
    school: "",
    subject: nameOf(subjects, row.subjectKey),
  }));
}

/** What one school's grade did in a month, or nothing of it where that would say who. */
export function toUseRow(
  row: { done: number; enrolled: number; month: Date | null; students: number },
  use = toUse([row]),
) {
  const { done, enrolled, month, students } = row;
  const isShown = use.share !== null;

  return {
    ...use,
    done: isShown ? done : null,
    enrolled: isShown ? enrolled : null,
    month: month ? toIsoDay(month) : "",
    students: isShown ? students : null,
  };
}

/** A year's classes one after another, so a large school is never whole in memory. */
export async function* readClasses({
  now,
  schoolId,
  termKey,
  withScores = false,
  yearId,
}: {
  now: Date;
  schoolId: string;
  termKey: string;
  withScores?: boolean;
  yearId: string;
}): AsyncGenerator<ClassTerm> {
  const classes = await workInSchool(schoolId, ({ db }) =>
    db.query.schoolClasses.findMany({ columns: { id: true, name: true }, where: { yearId } }),
  );

  for (const { id } of (classes ?? []).toSorted((a, b) => byClassName(a.name, b.name))) {
    // oxlint-disable-next-line no-await-in-loop -- One class in memory at a time.
    const term = await workInSchool(schoolId, ({ db, school }) =>
      readClassTerm({
        classId: id,
        db,
        isTheirs: () => true,
        now,
        school,
        seesSkillsOf: () => !withScores,
        subjectId: null,
        teaches: false,
        termKey,
        withScores,
      }),
    );

    if (term) {
      yield term;
    }
  }
}

type GradeSkill = {
  followed: Followed[];
  gettingThere: Set<string>;
  gradeKey: string;
  knows: Set<string>;
  needsHand: Set<string>;
  skillId: string;
  subjectKey: string;
};

/** Each skill of each grade, added up as its classes are read. */
async function addSkills(classes: AsyncIterable<ClassTerm>): Promise<GradeSkill[]> {
  const found = new Map<string, GradeSkill>();

  for await (const { skills, standings, students, subjects } of classes) {
    const subjectOf = new Map(skills.map((one) => [one.skillId, one.classSubjectId]));
    const gradeOf = new Map(students.map(({ gradeKey, personId }) => [personId, gradeKey]));

    for (const { level, personId, skillId } of standings) {
      const subject = subjects.find(({ id }) => id === subjectOf.get(skillId));
      const gradeKey = gradeOf.get(personId);

      if (level && subject && gradeKey) {
        const key = `${gradeKey}:${subject.key}:${skillId}`;

        const own = found.get(key) ?? {
          followed: [subject.followed.get(gradeKey) ?? null],
          gettingThere: new Set(),
          gradeKey,
          knows: new Set(),
          needsHand: new Set(),
          skillId,
          subjectKey: subject.key,
        };

        own[level].add(personId);
        found.set(key, own);
      }
    }
  }

  return [...found.values()];
}

export async function* readGradeSkills(
  asked: Parameters<typeof readClasses>[0],
  language: string,
): AsyncGenerator<GradeSkillRow[]> {
  const { schoolId } = asked;
  const skills = await nameSkills(await addSkills(readClasses(asked)));

  const year = await workInSchool(schoolId, ({ db, school }) =>
    readResultsYear({ db, now: asked.now, school }),
  );

  if (!year) {
    return;
  }

  const { languages, stages, subjects } = year.rules;
  const nameOf = toNamer({ language, languages });
  const grades = stages.flatMap((stage) => stage.grades);

  const named = await nameCourses([
    ...subjects,
    ...skills.map(({ subjectKey }) => ({ key: subjectKey, name: { en: subjectKey } })),
  ]);

  const placeOf = toPlaceOf({ grades, subjects: named });

  yield skills
    .toSorted((a, b) => placeOf(a) - placeOf(b) || a.name.localeCompare(b.name))
    .map(({ codes, gettingThere, gradeKey, knows, name, needsHand, subjectKey }) => {
      const students = gettingThere.size + knows.size + needsHand.size;
      const show = (count: number) => (students < FEWEST_STUDENTS ? null : count);

      return {
        codes: toCodes(codes),
        gettingThere: show(gettingThere.size),
        grade: nameOf(grades, gradeKey),
        knows: show(knows.size),
        needsHand: show(needsHand.size),
        skill: name,
        students: show(students),
        subject: nameOf(named, subjectKey),
      };
    });
}

/** Both of what a term can be looked at by, where it has both. */
export async function readBoth({
  now,
  schoolId,
  termKey,
}: {
  now: Date;
  schoolId: string;
  termKey: string | null;
}): Promise<Results[]> {
  const seen = await workInSchool(schoolId, async ({ db, school }) => {
    const first = await readResults({ asked: { measure: null, termKey }, db, now, school });
    const other = first?.measures.find((one) => one !== first.measure);

    return other && first
      ? [
          first,
          await readResults({ asked: { measure: other, termKey: first.termKey }, db, now, school }),
        ]
      : [first];
  });

  return Promise.all(
    (seen ?? [])
      .filter((one) => one !== null)
      .map(async (one) => ({ ...one, subjects: await nameCourses(one.subjects) })),
  );
}
