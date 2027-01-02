import "server-only";
import { type z } from "zod";
import { askSchool, askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer, withData } from "../access/school-answer";
import { waitsForPlan } from "../content/get-item-wait";
import { getQuestionStates } from "../library/questions-making";
import { defineSchoolTask } from "../phone/define-school-task";
import { pickStage } from "../work/old-enough";
import { findStops, showGoal } from "./find-stops";
import { type PathReaders, type StopsLibrary, loadStops } from "./load-stops";
import { type FoundStop, type PathRow, type PathsToGive, pathsToGiveSchema } from "./path-contract";
import { planStops } from "./plan-path";
import { type PathAsked, type PathNeeds, pathAskedSchema, seePathNeeds } from "./see-path-needs";

type Student = PathNeeds["students"][number];

/** One student with one goal, and what would take them there. */
type Planned = {
  classSubjectId: string;
  goalId: string;
  readers: PathReaders;
  stops: FoundStop[];
  student: Student;
};

/** Null for a student whose grade nobody writes for. */
function findReaders({
  classSubjectId,
  needs: { subjects },
  student: { age, gradeKey },
}: {
  classSubjectId: string;
  needs: PathNeeds;
  student: Student;
}): PathReaders | null {
  const subject = subjects.find(({ id }) => id === classSubjectId);

  return subject && age !== null
    ? {
        age,
        // The same topic's lesson for readers of another age is no lesson of theirs.
        askedItemIds: subject.asked.flatMap(({ itemId, stage }) =>
          stage === pickStage(age) ? [itemId] : [],
        ),
        followed: subject.followed[gradeKey] ?? null,
        givenLessonIds: subject.givenLessonIds,
        gradeKey,
        ownLessonIds: subject.ownLessonIds,
      }
    : null;
}

function listAnswered(needs: PathNeeds, students: readonly Pick<Student, "personId">[]) {
  const ids = new Set(students.map(({ personId }) => personId));

  return new Set(
    needs.answered.flatMap(({ itemId, personId }) => (ids.has(personId) ? [itemId] : [])),
  );
}

function planEach({ library, needs }: { library: StopsLibrary; needs: PathNeeds }): Planned[] {
  return needs.goals.flatMap((goal) => {
    const { classSubjectId, personId, skillId: goalId } = goal;
    const student = needs.students.find((one) => one.personId === personId);
    const readers = student && findReaders({ classSubjectId, needs, student });

    if (!student || !readers) {
      return [];
    }

    const needsHand = new Set(
      needs.needs.flatMap((need) =>
        need.personId === personId && need.level === "needsHand" ? [need.skillId] : [],
      ),
    );

    const wanted = planStops({ before: library.before.get(goalId) ?? [], goal, needsHand });

    const stops = findStops({ answered: listAnswered(needs, [student]), library, readers, wanted });

    return stops.length > 0 ? [{ classSubjectId, goalId, readers, stops, student }] : [];
  });
}

function toRow({
  library,
  needs,
  own,
}: {
  library: StopsLibrary;
  needs: PathNeeds;
  own: readonly [Planned, ...Planned[]];
}): PathRow {
  const [{ classSubjectId, goalId, readers, stops: first }] = own;
  const students = own.map(({ student }) => student);
  const answered = listAnswered(needs, students);
  const ids = new Set(students.map(({ personId }) => personId));

  const find = (wanted: Parameters<typeof findStops>[0]["wanted"]) =>
    findStops({ answered, library, readers, wanted });

  // The questions are the ones none of them answered, when there are enough.
  const stops = find(first.map(({ kind, skillId }) => ({ kind, skillId })));
  const has = new Set(stops.map(({ key }) => key));

  const others = needs.needs
    .filter((need) => need.classSubjectId === classSubjectId && ids.has(need.personId))
    .map(({ skillId }) => skillId);

  return {
    age: readers.age,
    classSubjectId,
    goal: showGoal({ library, skillId: goalId }),
    goals: [...new Set(others)]
      .filter((skillId) => skillId !== goalId)
      .map((skillId) => showGoal({ library, skillId }))
      .filter(({ name }) => name !== ""),
    gradeKey: readers.gradeKey,
    more: find(
      [goalId, ...(library.before.get(goalId) ?? [])].flatMap((skillId) => [
        { kind: "lesson" as const, skillId },
        { kind: "practice" as const, skillId },
      ]),
    ).filter(({ key }) => !has.has(key)),
    stops,
    students: students.map(({ enrollmentId, name, personId }) => ({
      enrollmentId,
      name,
      personId,
    })),
  };
}

const isMissing = ({ state }: FoundStop) => state === "missing";

const isToWrite = (stop: FoundStop) => stop.kind === "practice" && isMissing(stop);

/** The same row, which says what somebody is writing the questions of now. */
async function findMaking({
  ask,
  row: { more, stops, ...row },
}: {
  ask: typeof askSchool;
  row: PathRow;
}): Promise<PathRow> {
  const { age, classSubjectId } = row;

  const states = await getQuestionStates({
    about: { classSubjectId },
    age,
    ask,
    ids: [...stops, ...more].filter((stop) => isToWrite(stop)).map(({ skillId }) => skillId),
  });

  const show = (stop: FoundStop): FoundStop =>
    isToWrite(stop) && states[stop.skillId] === "writing" ? { ...stop, state: "making" } : stop;

  return { ...row, more: more.map((stop) => show(stop)), stops: stops.map((stop) => show(stop)) };
}

async function findPaths({
  ask,
  asked,
  needs,
}: {
  ask: typeof askSchool;
  asked: PathAsked;
  needs: PathNeeds;
}): Promise<PathsToGive> {
  const readers = needs.goals.flatMap(({ classSubjectId, personId }) => {
    const student = needs.students.find((one) => one.personId === personId);
    return (student && findReaders({ classSubjectId, needs, student })) || [];
  });

  const library = await loadStops({
    goalIds: needs.goals.map(({ skillId }) => skillId),
    language: needs.teachingLanguage,
    otherIds: needs.needs.map(({ skillId }) => skillId),
    readers,
  });

  const groups = Map.groupBy(
    planEach({ library, needs }),
    ({ classSubjectId, goalId, readers: { gradeKey }, stops }) =>
      [classSubjectId, gradeKey, goalId, ...stops.map(({ key }) => key)].join(" "),
  );

  const proposed = [...groups.values()]
    .flatMap(([first, ...others]) =>
      first ? [toRow({ library, needs, own: [first, ...others] })] : [],
    )
    .toSorted((a, b) => b.students.length - a.students.length);

  const rows = await Promise.all(proposed.map((row) => findMaking({ ask, row })));

  const lacks = rows.some(({ stops }) => stops.some((stop) => isMissing(stop)));

  return {
    classId: asked.classId,
    className: needs.className,
    languages: needs.languages,
    needsPlan:
      lacks && (await waitsForPlan({ pieces: ["lessons", "questions"], schoolId: needs.schoolId })),
    rows,
    subjects: needs.subjects.map(({ id, key, name }) => ({ id, key, name })),
  };
}

/** Null for whoever may not give work here, or a year that's over. */
type Answer = Promise<SchoolAnswer<z.output<typeof pathsToGiveSchema> | null>>;

/**
 * The paths a class's students would be given, by what they need: everybody's who needs a hand, or some students', for
 * what each needs first or for one skill.
 */
export async function getPathsToGive(asked: PathAsked): Answer {
  "use cache: private";

  return withData(await askSchool(seePathNeeds, asked), async (needs) => ({
    data: await findPaths({ ask: askSchool, asked, needs }),
    status: "ready",
  }));
}

/** The same for an action, such as picking another goal. */
export async function findPathsNow(asked: PathAsked): Answer {
  return withData(await askSchoolNow(seePathNeeds, asked), async (needs) => ({
    data: await findPaths({ ask: askSchoolNow, asked, needs }),
    status: "ready",
  }));
}

export const openPaths = defineSchoolTask({
  input: pathAskedSchema,
  name: "openPaths",
  output: pathsToGiveSchema.nullable(),
  run: getPathsToGive,
});
