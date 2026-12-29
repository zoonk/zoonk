import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { type z } from "zod";
import { getLessonNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { listSkillsToPractice } from "../../library/items/practice-bank";
import { listWrittenLessons } from "../../library/lessons/list-written-lessons";
import { isSharedLesson, readLessonStage } from "../../library/lessons/read-lesson-stage";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer, withData } from "../access/school-answer";
import { type TextToRead, listTextsFor, readReadingText } from "../reading/reading-texts";
import { listTopicsNow } from "../room/topics-now";
import { getCourseUnits } from "../student/get-my-day";
import { type ExamToGive, listExamsToGive } from "../tests/official-exams";
import { type OwnTest, listOwnTests } from "../tests/own-tests";
import { seeRubrics } from "../writing/see-rubrics";
import { STAGES, isOldEnough } from "./old-enough";
import { type PracticeToGive, getPracticeToGive } from "./practice-to-give";
import { seeToGive } from "./see-to-give";
import { listSkillsNow } from "./skills-now";

const MOST_LESSONS = 3;
/** Practice is offered on what the class did lately, newest first. */
const RECENT_LESSONS = 6;
const MOST_SKILLS = 6;
/** With no lesson to give, the next topics are each a press from having one. */
const MOST_TOPICS = 3;

type Room = NonNullable<z.output<typeof seeToGive.output>>;

/** What a class can be given to do, and by whom. What only our server works with stays here. */
type GiveRoom = Omit<
  Room,
  | "askedItemIds"
  | "courses"
  | "gradeKeys"
  | "lastItemIds"
  | "lessonIds"
  | "mayGoAhead"
  | "newLessonIds"
  | "ownLessonIds"
  | "place"
>;

/** Null for whoever may not give work here, or a year that's over. */
export type GiveMenu = GiveRoom & {
  /** The official exams this class sits, those with something to ask. */
  exams: ExamToGive[];
  /** Whether students may open the lessons after the next one. Null with none to open. */
  goAhead: boolean | null;
  /** Lessons, practice and questions about earlier years all come from one. It may have none written yet. */
  hasCourse: boolean;
  lessons: { id: string; minutes: number; title: string }[];
  /** What they gave other classes in this subject, those of the same grades first. */
  ownTests: OwnTest[];
  /** Practice there are questions for: on what the class did lately, and then on what it's at. */
  skills: { id: string; name: string }[];
  /** What the class is at, with no lesson yet. Empty once there's one to give. */
  topics: { id: string; title: string }[];
};

function toRoom({
  askedItemIds: _asked,
  courses: _courses,
  gradeKeys: _grades,
  lastItemIds: _last,
  lessonIds: _lessons,
  mayGoAhead: _goAhead,
  newLessonIds: _new,
  ownLessonIds: _own,
  place: _place,
  ...room
}: Room) {
  return room;
}

async function listTestsFor({
  classSubjectId,
  room: { gradeKeys, subjectKey },
}: {
  classSubjectId: string;
  room: Room;
}): Promise<OwnTest[]> {
  const answer = await askSchool(listOwnTests, {});
  const tests = answer.status === "ready" ? answer.data.tests : [];
  const isOfGrade = (test: OwnTest) => test.gradeKeys.some((key) => gradeKeys.includes(key));

  return tests
    .filter(
      ({ classes, subjectKey: key }) =>
        key === subjectKey && !classes.some((one) => one.classSubjectId === classSubjectId),
    )
    .toSorted((a, b) => Number(isOfGrade(b)) - Number(isOfGrade(a)));
}

type Student = Room["students"][number];

/** A class of several grades is offered what suits its oldest: who's too young for it is left out later. */
function getOldest({ students }: Room): number | null {
  const ages = students.flatMap(({ age }) => age ?? []);
  return ages.length > 0 ? Math.max(...ages) : null;
}

/** The youngest of the ones it's for, whom all of it must suit. Null for no one in particular. */
function getYoungestOf({
  personIds,
  students,
}: {
  personIds: readonly string[];
  students: Student[];
}) {
  const ages = students.flatMap(({ age, personId }) =>
    personIds.includes(personId) ? (age ?? []) : [],
  );

  return ages.length > 0 ? Math.min(...ages) : null;
}

function keepOldEnough({ stage, students }: { stage: ContentStage | null; students: Student[] }) {
  return students.filter(({ age }) => age !== null && isOldEnough({ age, stage }));
}

/**
 * What a teacher could give next: the course's next lessons, and practice on what they did lately or are at.
 * Without our lessons, only a test of their own.
 */
export async function getGiveMenu({
  classSubjectId,
}: {
  classSubjectId: string;
}): Promise<SchoolAnswer<GiveMenu | null>> {
  "use cache: private";

  return withData(await askSchool(seeToGive, { classSubjectId }), async (room) => {
    if (!room.hasLessons) {
      const ownTests = await listTestsFor({ classSubjectId, room });

      return {
        data: {
          ...toRoom(room),
          exams: [],
          goAhead: null,
          hasCourse: false,
          lessons: [],
          ownTests,
          skills: [],
          topics: [],
        },
        status: "ready",
      };
    }

    const given = new Set(room.lessonIds);
    const age = getOldest(room);

    const courses = await Promise.all(
      toIdKey(room.courses.map(({ courseId }) => courseId)).map((id) => getCourseUnits(id)),
    );

    const ahead = courses
      .filter(({ stage }) => age !== null && isOldEnough({ age, stage }))
      .map(({ units }) => {
        const inOrder = units.flatMap((unit) => unit.lessons);
        const last = inOrder.findLastIndex(({ id }) => given.has(id));
        return inOrder.slice(last + 1, last + 1 + MOST_LESSONS);
      });

    const own = await listWrittenLessons(room.ownLessonIds.filter((id) => !given.has(id)));

    const topics = await listTopicsNow(room);

    const [exams, ownTests, skills] = await Promise.all([
      listExamsToGive(room),
      listTestsFor({ classSubjectId, room }),
      age === null
        ? []
        : listSkillsNow({
            age,
            lessonIds: room.lessonIds.slice(-RECENT_LESSONS).toReversed(),
            most: MOST_SKILLS,
            topics,
          }),
    ]);

    const lessons = [
      ...own.filter(({ stage }) => age !== null && isOldEnough({ age, stage })),
      ...ahead.flat(),
    ];

    return {
      data: {
        ...toRoom(room),
        exams,
        // The next one opens for everybody by itself.
        goAhead: ahead.some((next) => next.length > 1) ? room.mayGoAhead : null,
        hasCourse: room.courses.length > 0,
        lessons,
        ownTests,
        skills,
        topics:
          lessons.length === 0
            ? topics.slice(0, MOST_TOPICS).map(({ id, title }) => ({ id, title }))
            : [],
      },
      status: "ready",
    };
  });
}

export type ToGive = GiveRoom & {
  /** False when some are too young for it: `students` then has only the others. */
  isForAll: boolean;
  /** Null when what was asked for can't be given to this class. */
  what:
    | { kind: "lesson"; lessonId: string; minutes: number; title: string }
    | (PracticeToGive & { kind: "practice" })
    | (TextToRead & { kind: "readAloud" })
    | null;
};

function toReceivers({ room, stage }: { room: Room; stage: ContentStage | null }) {
  const students = keepOldEnough({ stage, students: room.students });
  return { ...toRoom(room), isForAll: students.length === room.students.length, students };
}

/** Only what `giveWork` would take: a lesson someone keeps to themselves has no name here. */
async function findLessonToGive({
  age,
  lessonId,
  ownLessonIds,
}: {
  age: number;
  lessonId: string;
  ownLessonIds: readonly string[];
}) {
  const [isShared, stage] = await Promise.all([
    isSharedLesson(lessonId),
    readLessonStage(lessonId),
  ]);

  if (!(isShared || ownLessonIds.includes(lessonId)) || !isOldEnough({ age, stage })) {
    return null;
  }

  const [lesson] = await getLessonNameRows([lessonId]);
  return lesson ? { ...lesson, stage } : null;
}

/** One lesson, or practice on one skill, ready to give with a press. */
export async function getToGive({
  classSubjectId,
  lessonId,
  personIds = [],
  skillId,
  textId,
}: {
  classSubjectId: string;
  lessonId?: string;
  /** Whom the teacher has in mind. */
  personIds?: string[];
  skillId?: string;
  /** Something to read aloud. */
  textId?: string;
}): Promise<SchoolAnswer<ToGive | null>> {
  "use cache: private";

  return withData(
    await askSchool(seeToGive, { classSubjectId }),
    async (room): Promise<SchoolAnswer<ToGive>> => {
      if (!room.hasLessons) {
        return { status: "notFound" };
      }

      const age = getYoungestOf({ personIds, students: room.students }) ?? getOldest(room);

      if (skillId && age !== null) {
        const { askedItemIds } = room;
        const practice = await getPracticeToGive({ age, askedItemIds, skillId });

        return {
          data: {
            ...toReceivers({ room, stage: practice?.stage ?? null }),
            what: practice && { kind: "practice", ...practice },
          },
          status: "ready",
        };
      }

      if (textId) {
        const text = room.canListen ? await readReadingText(textId) : null;

        return {
          data: { ...toRoom(room), isForAll: true, what: text && { kind: "readAloud", ...text } },
          status: "ready",
        };
      }

      const lesson =
        lessonId && age !== null
          ? await findLessonToGive({ age, lessonId, ownLessonIds: room.ownLessonIds })
          : null;

      return {
        data: {
          ...(lesson
            ? toReceivers({ room, stage: lesson.stage })
            : { ...toRoom(room), isForAll: true }),
          what: lesson && {
            kind: "lesson",
            lessonId: lesson.id,
            minutes: lesson.estimatedMinutes,
            title: lesson.title,
          },
        },
        status: "ready",
      };
    },
  );
}

/** Which of these skills there's practice on for some students, so nothing about them leads to an empty page. */
export async function listSkillsToGive({
  classSubjectId,
  personIds,
  skillIds,
}: {
  classSubjectId: string;
  personIds: string[];
  skillIds: string[];
}): Promise<string[]> {
  "use cache: private";

  const answer = await askSchool(seeToGive, { classSubjectId });
  const room = answer.status === "ready" ? answer.data : null;
  const age = room?.hasLessons ? (getYoungestOf({ personIds, ...room }) ?? getOldest(room)) : null;

  return age === null
    ? []
    : [
        ...(await listSkillsToPractice({
          skillIds: toIdKey(skillIds),
          stages: STAGES.filter((stage) => isOldEnough({ age, stage })),
        })),
      ];
}

/** What this class could read aloud, the easiest first. Null where the school doesn't listen. */
export async function getTextsToGive({
  classSubjectId,
}: {
  classSubjectId: string;
}): Promise<SchoolAnswer<TextToRead[] | null>> {
  "use cache: private";

  return withData(await askSchool(seeToGive, { classSubjectId }), async (room) => ({
    data: room.canListen
      ? await listTextsFor({ age: getOldest(room), languages: [...room.languages].toSorted() })
      : null,
    status: "ready",
  }));
}

/** What a text could be read for in this class. */
export async function getRubrics({ classSubjectId }: { classSubjectId: string }) {
  "use cache: private";

  return askSchool(seeRubrics, { classSubjectId });
}
