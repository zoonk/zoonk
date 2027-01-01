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

type OfStudent = Pick<StudentRow, "className" | "student" | "subject">;

/** Each student by name, in a class's file and in a school's. */
function listStudentTabs(
  { activities, studentSkills }: { activities: Rows<ActivityRow>; studentSkills: Rows<StudentRow> },
  { about, learning, levels, place, tabs, use, values }: ReportWords,
): Tab[] {
  const who = [
    { ...place.className, value: ({ className }: OfStudent) => className },
    { ...place.student, value: ({ student }: OfStudent) => student },
    { ...place.subject, value: ({ subject }: OfStudent) => subject },
  ];

  return [
    makeTab({
      about: about.students,
      columns: [
        ...who,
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
        ...who,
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

type OfSkill = Pick<ClassFile["skills"][number], "codes" | "skill" | "subject">;

/** What a skill is, wherever one has a row of its own. */
function listSkillColumns({ place }: ReportWords) {
  return [
    { ...place.subject, value: ({ subject }: OfSkill) => subject },
    { ...place.skill, value: ({ skill }: OfSkill) => skill },
    { ...place.codes, value: ({ codes }: OfSkill) => codes },
  ];
}

type AtLevels = Record<"gettingThere" | "knows" | "needsHand", number | null>;

/** How many students stand where on it. */
function listLevelColumns({ learning }: ReportWords) {
  return [
    { ...learning.knows, value: ({ knows }: AtLevels) => knows },
    { ...learning.gettingThere, value: ({ gettingThere }: AtLevels) => gettingThere },
    { ...learning.needsHand, value: ({ needsHand }: AtLevels) => needsHand },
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
  const { about, facts, place, tabs, use, values } = words;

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
          {
            ...place.activity,
            value: ({ isPaths, kind, title }) =>
              isPaths ? values.ownPaths : title || values.kinds[kind],
          },
          {
            ...place.kind,
            value: ({ isPaths, kind }) => (isPaths ? values.ownPaths : values.kinds[kind]),
          },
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
        columns: [...listSkillColumns(words), ...listLevelColumns(words)],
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
          ...listSkillColumns(words),
          { ...learning.students, value: ({ students }) => students },
          ...listLevelColumns(words),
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
