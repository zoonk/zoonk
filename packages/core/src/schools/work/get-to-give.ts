import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { type z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { listSkillsToPractice } from "../../library/items/practice-bank";
import { listWrittenLessons } from "../../library/lessons/list-written-lessons";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer, withData } from "../access/school-answer";
import { type QuestionsMaking, getQuestionsMaking } from "../library/questions-making";
import { pictureSkills } from "../library/skill-pictures";
import { type TextToRead, readReadingText } from "../reading/reading-texts";
import { listTopicsNow } from "../room/topics-now";
import { getCourseUnits } from "../student/get-my-day";
import { type ExamToGive, listExamsToGive } from "../tests/official-exams";
import { type OwnTest, listOwnTests } from "../tests/own-tests";
import { findLessonToGive } from "./lesson-to-give";
import { canBeAsked, getAgeToSuit, getOldest, isOldEnough, listStagesToAsk } from "./old-enough";
import { type PracticeToGive, getPracticeToGive } from "./practice-to-give";
import { seeToGive } from "./see-to-give";
import { listSkillsNow } from "./skills-now";

const MOST_LESSONS = 7;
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
  | "given"
  | "gradeKeys"
  | "justTaughtIds"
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
  /** Lessons or topics, so a test can be about them. */
  hasTaught: boolean;
  /** Lessons, practice and questions about earlier years all come from one. It may have none written yet. */
  hasCourse: boolean;
  lessons: { id: string; minutes: number; picture: LessonIcon | null; title: string }[];
  /** What they gave other classes in this subject, those of the same grades first. */
  ownTests: OwnTest[];
  /** What to practice: what the class did lately, and then what it's at, those with questions first. */
  skills: { hasQuestions: boolean; id: string; name: string; picture: LessonIcon | null }[];
  /** What the class is at, with no lesson yet. Empty once there's one to give. */
  topics: { id: string; picture: LessonIcon | null; title: string }[];
};

function toRoom({
  askedItemIds: _asked,
  courses: _courses,
  given: _given,
  gradeKeys: _grades,
  justTaughtIds: _justTaught,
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
  "use cache: private";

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

type Suits = typeof isOldEnough;

function keepSuited({
  stage,
  students,
  suits,
}: {
  stage: ContentStage | null;
  students: Student[];
  suits: Suits;
}) {
  return students.filter(({ age }) => age !== null && suits({ age, stage }));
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
          hasTaught: false,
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
        hasTaught: room.lessonIds.length > 0 || room.lastItemIds.length > 0,
        lessons,
        ownTests,
        skills,
        topics:
          lessons.length === 0
            ? topics.slice(0, MOST_TOPICS).map(({ id, picture, title }) => ({ id, picture, title }))
            : [],
      },
      status: "ready",
    };
  });
}

/** Fewer than these isn't much to practice with. */
const FEW_QUESTIONS = 3;

export type ToGive = GiveRoom & {
  /** More questions on the skill that was asked for, when it has few or none. */
  making: (QuestionsMaking & { picture: LessonIcon | null; title: string }) | null;
  /** False when some are too young for it: `students` then has only the others. */
  isForAll: boolean;
  /** Null when what was asked for can't be given to this class. */
  what:
    | {
        kind: "lesson";
        lessonId: string;
        minutes: number;
        picture: LessonIcon | null;
        title: string;
      }
    | (PracticeToGive & { kind: "practice"; picture: LessonIcon | null })
    | (TextToRead & { kind: "readAloud" })
    | null;
};

function toReceivers({
  room,
  stage,
  suits,
}: {
  room: Room;
  stage: ContentStage | null;
  suits: Suits;
}) {
  const students = keepSuited({ stage, students: room.students, suits });
  return { ...toRoom(room), isForAll: students.length === room.students.length, students };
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

      const age = getAgeToSuit({ personIds, ...room });

      if (skillId && age !== null) {
        const { askedItemIds } = room;

        const [practice, pictures, names, making] = await Promise.all([
          getPracticeToGive({ age, askedItemIds, skillId }),
          pictureSkills([skillId]),
          getSkillNameRows([skillId]),
          getQuestionsMaking({ about: { classSubjectId }, age, ask: askSchool, ids: [skillId] }),
        ]);

        const picture = pictures.get(skillId) ?? null;
        const [named] = names;

        return {
          data: {
            ...(practice
              ? toReceivers({ room, stage: practice.stage, suits: canBeAsked })
              : { ...toRoom(room), isForAll: true }),
            making:
              making && named && (practice?.questions.length ?? 0) < FEW_QUESTIONS
                ? { ...making, picture, title: named.name }
                : null,
            what: practice && { kind: "practice", picture, ...practice },
          },
          status: "ready",
        };
      }

      if (textId) {
        const text = room.canListen ? await readReadingText(textId) : null;

        return {
          data: {
            ...toRoom(room),
            isForAll: true,
            making: null,
            what: text && { kind: "readAloud", ...text },
          },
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
            ? toReceivers({ room, stage: lesson.stage, suits: isOldEnough })
            : { ...toRoom(room), isForAll: true }),
          making: null,
          what: lesson && {
            kind: "lesson",
            lessonId: lesson.id,
            minutes: lesson.estimatedMinutes,
            picture: lesson.picture,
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
  const age = room?.hasLessons ? getAgeToSuit({ personIds, ...room }) : null;

  return age === null
    ? []
    : [
        ...(await listSkillsToPractice({
          skillIds: toIdKey(skillIds),
          stages: listStagesToAsk(age),
        })),
      ];
}
