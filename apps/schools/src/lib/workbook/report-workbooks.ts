import "server-only";
import { type ClassFile } from "@zoonk/core/schools/results/export-class-report";
import { type SchoolFile } from "@zoonk/core/schools/results/export-results";
import { type TownFile } from "@zoonk/core/schools/results/export-town";
import { type ActivityRow, type StudentRow } from "@zoonk/core/schools/results/report-rows";
import { type UseMonthRow } from "@zoonk/core/schools/results/school-rows";
import { makeTab } from "./make-tab";
import { type ReportWords } from "./report-words";
import { type Tab, type Workbook } from "./write-workbook";

type Rows<Row> = AsyncIterable<readonly Row[]> | readonly Row[];

/** Each student by name, in a class's file and in a school's. */
function listStudentTabs(
  { activities, studentSkills }: { activities: Rows<ActivityRow>; studentSkills: Rows<StudentRow> },
  { about, learning, levels, place, tabs, use, values }: ReportWords,
): Tab[] {
  return [
    makeTab({
      about: about.students,
      columns: [
        { ...place.className, value: ({ className }) => className },
        { ...place.student, value: ({ student }) => student },
        { ...place.subject, value: ({ subject }) => subject },
        { ...place.skill, value: ({ skill }) => skill },
        { ...place.codes, value: ({ codes }) => codes },
        { ...learning.level, value: ({ level }) => level && levels[level] },
        { ...learning.lastAnswers, value: ({ of }) => of },
        { ...learning.right, value: ({ right }) => right },
        { ...learning.lastOn, value: ({ lastOn }) => lastOn },
      ],
      name: tabs.students,
      rows: studentSkills,
    }),
    makeTab({
      about: about.activities,
      columns: [
        { ...place.className, value: ({ className }) => className },
        { ...place.student, value: ({ student }) => student },
        { ...place.subject, value: ({ subject }) => subject },
        { ...place.activity, value: ({ kind, title }) => title || values.kinds[kind] },
        { ...place.kind, value: ({ kind }) => values.kinds[kind] },
        { ...place.day, value: ({ day }) => day },
        { ...use.isDone, value: ({ isDone }) => (isDone ? values.yes : values.no) },
        { ...learning.asked, value: ({ of }) => of },
        { ...learning.right, value: ({ right }) => right },
      ],
      name: tabs.activities,
      rows: activities,
    }),
  ];
}

/** A month of each grade and subject, in every school of a town or in one. */
function makeUseTab(
  rows: readonly UseMonthRow[],
  { about, place, tabs, use }: ReportWords,
  { hasSchools }: { hasSchools: boolean },
): Tab {
  const school = { ...place.school, value: (row: UseMonthRow) => row.school };

  return makeTab({
    about: about.use,
    columns: [
      { ...place.month, value: ({ month }) => month },
      ...(hasSchools ? [school] : []),
      { ...place.grade, value: ({ grade }) => grade },
      { ...place.subject, value: ({ subject }) => subject },
      { ...use.didAny, value: ({ students }) => students },
      { ...use.enrolled, value: ({ enrolled }) => enrolled },
      { ...use.share, value: ({ share }) => share },
      { ...use.pieces, value: ({ done }) => done },
      { ...use.each, value: ({ each }) => each },
    ],
    name: tabs.use,
    rows,
  });
}

const join = (...names: string[]) => names.filter(Boolean).join(", ");

export function makeClassWorkbook(file: ClassFile, words: ReportWords): Workbook {
  const { about, facts, learning, place, tabs, use, values } = words;

  return {
    facts: [
      facts.madeOn(file.takenOn),
      facts.tookPart(file.took),
      facts.levels,
      facts.readBySchool,
    ],
    readMe: tabs.readMe,
    tabs: [
      makeTab({
        about: about.classUse,
        columns: [
          { ...place.activity, value: ({ kind, title }) => title || values.kinds[kind] },
          { ...place.kind, value: ({ kind }) => values.kinds[kind] },
          { ...place.subject, value: ({ subject }) => subject },
          { ...place.day, value: ({ day }) => day },
          { ...use.did, value: ({ done }) => done },
          { ...use.of, value: ({ of }) => of },
          { ...use.share, value: ({ done, of }) => (of > 0 ? done / of : null) },
        ],
        name: tabs.use,
        rows: file.use,
      }),
      makeTab({
        about: about.classLearning,
        columns: [
          { ...place.subject, value: ({ subject }) => subject },
          { ...place.skill, value: ({ skill }) => skill },
          { ...place.codes, value: ({ codes }) => codes },
          { ...learning.knows, value: ({ knows }) => knows },
          { ...learning.gettingThere, value: ({ gettingThere }) => gettingThere },
          { ...learning.needsHand, value: ({ needsHand }) => needsHand },
        ],
        name: tabs.learning,
        rows: file.skills,
      }),
      ...listStudentTabs(file, words),
    ],
    title: join(file.name, file.term, file.schoolName),
  };
}

export function makeSchoolWorkbook(file: SchoolFile, words: ReportWords): Workbook {
  const { about, facts, learning, place, tabs } = words;
  const { activities, classes, skills, studentSkills } = file;
  const hasStudents = activities !== null && studentSkills !== null;

  return {
    facts: [
      facts.madeOn(file.takenOn),
      facts.levels,
      facts.fewStudents,
      hasStudents ? facts.readBySchool : facts.readByStaff,
    ],
    readMe: tabs.readMe,
    tabs: [
      makeUseTab(file.use, words, { hasSchools: false }),
      makeTab({
        about: about.schoolLearning,
        columns: [
          { ...place.grade, value: ({ grade }) => grade },
          { ...place.subject, value: ({ subject }) => subject },
          { ...place.skill, value: ({ skill }) => skill },
          { ...place.codes, value: ({ codes }) => codes },
          { ...learning.students, value: ({ students }) => students },
          { ...learning.knows, value: ({ knows }) => knows },
          { ...learning.gettingThere, value: ({ gettingThere }) => gettingThere },
          { ...learning.needsHand, value: ({ needsHand }) => needsHand },
        ],
        name: tabs.learning,
        rows: skills,
      }),
      makeTab({
        about: about.classes,
        columns: [
          { ...place.grade, value: ({ grade }) => grade },
          { ...place.className, value: ({ className }) => className },
          { ...place.subject, value: ({ subject }) => subject },
          { ...learning.rightShare, value: ({ right }) => right },
          { ...learning.rightShareBefore, value: ({ rightBefore }) => rightBefore },
          { ...learning.average, value: ({ average }) => average },
          { ...learning.averageBefore, value: ({ averageBefore }) => averageBefore },
          { ...learning.students, value: ({ students }) => students },
        ],
        name: tabs.classes,
        rows: classes,
      }),
      ...(hasStudents ? listStudentTabs({ activities, studentSkills }, words) : []),
    ],
    title: join(file.name, file.term),
  };
}

export function makeTownWorkbook(file: TownFile, words: ReportWords): Workbook {
  const { about, facts, learning, place, tabs } = words;
  type Row = TownFile["results"][number];

  const where = [
    { ...place.grade, value: ({ grade }: Row) => grade },
    { ...place.school, value: ({ school }: Row) => school },
    { ...place.subject, value: ({ subject }: Row) => subject },
  ];

  const numbers = [
    { ...learning.rightShare, value: ({ right }: Row) => right },
    { ...learning.change, value: ({ change }: Row) => change },
    { ...learning.students, value: ({ students }: Row) => students },
  ];

  return {
    facts: [
      facts.madeOn(file.takenOn),
      file.test === null ? facts.ofEveryDay : facts.ofTest(file.test),
      facts.fewStudents,
      facts.readByTown,
    ],
    readMe: tabs.readMe,
    tabs: [
      makeUseTab(file.use, words, { hasSchools: true }),
      makeTab({
        about: about.townLearning,
        columns: [...where, ...numbers],
        name: tabs.learning,
        rows: file.results,
      }),
      makeTab({
        about: about.townSkills,
        columns: [
          ...where,
          { ...place.skill, value: ({ skill }) => skill },
          { ...place.codes, value: ({ codes }) => codes },
          ...numbers,
        ],
        name: tabs.skills,
        rows: file.skills,
      }),
    ],
    title: file.name,
  };
}
