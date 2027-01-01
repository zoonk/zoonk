import "server-only";
import { type z } from "zod";
import { getLessonSkillRows, getSkillsBefore, toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer, withData } from "../access/school-answer";
import { type OfficialCourse } from "../courses/followed-course";
import { type QuestionsMaking, getQuestionsMaking } from "../library/ask-questions";
import { listItemSkills } from "../library/item-lessons";
import { type ListedItem } from "../library/library-contract";
import { listGradeItems } from "../library/shared-items";
import { findPlace } from "../places/find-place";
import { getCourseUnits } from "../student/get-my-day";
import { getYoungest, isHeardAt } from "../work/old-enough";
import { seeToGive } from "../work/see-to-give";
import { listCandidates } from "./list-candidates";
import { FIRST_TEST_SKILLS, pickFirstTest, pickTest } from "./pick-test";

/** A test is on what was taught lately, and what a class did weeks ago is another's. */
export const RECENT_LESSONS = 12;
const NEXT_LESSONS = 4;
/** A child who hears each question is asked fewer. */
const HEARD_TEST_SKILLS = 3;

type Room = NonNullable<z.output<typeof seeToGive.output>>;
type Asked = { age: number; most: number; room: Room };

/** What a new test starts with. Where the bank has too little for it, `missingIds` is what nobody wrote any on yet. */
type TestStart = { itemIds: string[]; missingIds: string[] };

async function listCourseLessons({ courses }: Room): Promise<string[]> {
  const units = await Promise.all(
    toIdKey(courses.map(({ courseId }) => courseId)).map((id) => getCourseUnits(id)),
  );

  return units.flatMap((course) =>
    course.units.flatMap(({ lessons }) => lessons.map(({ id }) => id)),
  );
}

/** Every skill of some lessons, in the lessons' own order. */
async function listSkillsOf(lessonIds: readonly string[]): Promise<string[]> {
  const rows = await getLessonSkillRows(toIdKey(lessonIds));

  const inOrder = lessonIds.flatMap((id) =>
    rows.filter(({ lessonId }) => lessonId === id).map(({ skillId }) => skillId),
  );

  return [...new Set(inOrder)];
}

/** What was taught since the last test, or lately, in lessons or in class, or what comes first when nothing was yet. */
async function listTaughtSkills(room: Room): Promise<string[]> {
  const { lessonIds, newLessonIds } = room;
  const taught = newLessonIds.length > 0 ? newLessonIds : lessonIds;

  if (taught.length > 0) {
    return listSkillsOf(taught.slice(-RECENT_LESSONS));
  }

  if (room.lastItemIds.length > 0) {
    const topics = await Promise.all(room.lastItemIds.map((id) => listItemSkills(id)));
    return [...new Set(topics.flat())];
  }

  const course = await listCourseLessons(room);
  return listSkillsOf(course.slice(0, NEXT_LESSONS));
}

/** A few of a list, each as far from the next, so every part of a year has its share. */
function spread<Item>(items: readonly Item[], most: number): Item[] {
  const length = Math.min(items.length, most);

  return Array.from(
    { length },
    (_, turn) => items[Math.floor((turn * items.length) / length)],
  ).filter((item) => item !== undefined);
}

async function startTaught({ age, most, room }: Asked): Promise<TestStart> {
  const skillIds = await listTaughtSkills(room);
  const candidates = await listCandidates({ age, skillIds });

  const itemIds = pickTest({ askedItemIds: new Set(room.askedItemIds), candidates, skillIds });

  // A topic nobody has found a skill for yet is asked for itself.
  const taught = skillIds.length > 0 ? skillIds : room.lastItemIds;
  return { itemIds, missingIds: itemIds.length > 0 ? [] : spread(taught, most) };
}

/** What this year's course leans on and doesn't teach. */
async function listLeanedOn(own: readonly string[]): Promise<string[]> {
  const before = await getSkillsBefore(toIdKey(own));

  const inOrder = own.flatMap((id) =>
    before.filter(({ skillId }) => skillId === id).map(({ prerequisiteId }) => prerequisiteId),
  );

  return [...new Set(inOrder)];
}

/** What the curriculum asked the year before, or where this year starts when it has no year before. */
async function listTopicsBefore({
  official: { curriculum, gradeKey, subjectKey },
  place,
}: {
  official: OfficialCourse;
  place: string;
}): Promise<ListedItem[]> {
  const grades = findPlace({ code: place }).stages.flatMap((stage) => stage.grades);
  const before = grades[grades.findIndex(({ key }) => key === gradeKey) - 1];

  const [earlier, own] = await Promise.all(
    [before?.key, gradeKey].map((key) =>
      key === undefined ? [] : listGradeItems({ curriculum, gradeKey: key, subjectKey }),
    ),
  );

  // What a class writes isn't a question to pick an answer of.
  const [asked = [], start = []] = [earlier, own].map((topics = []) =>
    topics.filter(({ isWriting }) => !isWriting),
  );

  return asked.length > 0 ? asked : start;
}

/** What the class brings from before: what this year leans on, or a little of all the year before asked. */
async function startFirst({ age, most, room }: Asked): Promise<TestStart> {
  const { courses, place } = room;
  const own = await listSkillsOf(await listCourseLessons(room));
  const leanedOn = await listLeanedOn(own);
  const known = await listCandidates({ age, skillIds: leanedOn });

  if (known.length > 0) {
    return { itemIds: pickFirstTest({ candidates: known, skillIds: leanedOn }), missingIds: [] };
  }

  const years = await Promise.all(
    courses.flatMap(({ official }) => (official ? [listTopicsBefore({ official, place })] : [])),
  );

  const topics = spread(years.flat(), most);

  if (topics.length === 0) {
    const candidates = await listCandidates({ age, skillIds: own });
    return { itemIds: pickFirstTest({ candidates, skillIds: own }), missingIds: [] };
  }

  const candidates = await listCandidates({
    age,
    skillIds: [...new Set(topics.flatMap(({ skillIds }) => skillIds))],
  });

  const askable = new Set(candidates.map(({ skillId }) => skillId));
  const skillIds = topics.flatMap((topic) => topic.skillIds.find((id) => askable.has(id)) ?? []);

  return {
    itemIds: pickFirstTest({ candidates, skillIds }),
    // Half of them already say where to start.
    missingIds:
      skillIds.length * 2 >= topics.length
        ? []
        : topics
            .filter((topic) => !topic.skillIds.some((id) => askable.has(id)))
            .map(({ id }) => id),
  };
}

const NOTHING: TestStart = { itemIds: [], missingIds: [] };

/** What a test starts with, by rules: what was taught, or what the class brings from before. */
export async function findTestStart({
  isFirst,
  room,
}: {
  isFirst: boolean;
  room: Room;
}): Promise<TestStart> {
  const age = getYoungest(room);

  // Without our questions its teacher writes them all.
  if (age === null || !room.hasLessons) {
    return NOTHING;
  }

  const asked = { age, most: isHeardAt(age) ? HEARD_TEST_SKILLS : FIRST_TEST_SKILLS, room };
  return isFirst ? startFirst(asked) : startTaught(asked);
}

/** What each kind of new test still needs somebody to have made. Null for one with questions to start with. */
export type TestStarts = { first: QuestionsMaking | null; taught: QuestionsMaking | null };

/** Asked where a teacher starts a test, so none of them opens empty. */
export async function getTestStarts({
  classSubjectId,
}: {
  classSubjectId: string;
}): Promise<SchoolAnswer<TestStarts | null>> {
  "use cache: private";

  return withData(await askSchool(seeToGive, { classSubjectId }), async (room) => {
    const find = async (isFirst: boolean) => {
      const { itemIds, missingIds } = await findTestStart({ isFirst, room });

      const making = await getQuestionsMaking({
        about: { classSubjectId },
        age: getYoungest(room),
        ask: askSchool,
        ids: missingIds,
      });

      const isComing = making?.state === "writing" || making?.state === "none";
      const mayHelp = making?.state === "writing" || making?.mayAsk;
      // What can't be made keeps nobody from what there is, or from writing their own.
      return mayHelp && (isComing || itemIds.length === 0) ? making : null;
    };

    const [first, taught] = await Promise.all([
      room.hadFirstTest ? null : find(true),
      room.lessonIds.length > 0 || room.lastItemIds.length > 0 ? find(false) : null,
    ]);

    return { data: { first, taught }, status: "ready" };
  });
}
