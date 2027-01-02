import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { readPracticeSkill } from "../../library/items/practice-bank";
import { listLessonPictures } from "../../library/lessons/list-lesson-pictures";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer, withData } from "../access/school-answer";
import { shaped } from "../access/shaped";
import { listItemSkills } from "../library/item-lessons";
import { defineSchoolTask } from "../phone/define-school-task";
import { getCourseUnits } from "../student/get-my-day";
import { getPlan } from "../teaching/get-plan";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { seeCardTest } from "../tests/see-card-test";
import { FIRST_VERSION, type GivenQuestion } from "../work/assignment-content";
import { makeVersion } from "../work/make-version";
import { getYoungest, isHeardAt, listStagesToAsk } from "../work/old-enough";
import { copyBankQuestions } from "../work/practice-questions";
import { listSkillsNow } from "../work/skills-now";
import { pickRoomItems } from "./pick-room-items";
import { toRoomQuestions } from "./plan-questions";
import { fitsCard, fitsChalk, listAsked, sealRoomSet, toRoomQuestion } from "./room-set";
import { roomViewSchema, seeRoom } from "./see-room";
import { listTopicLessons, listTopicsNow } from "./topics-now";

/** What a paper card can answer. */
const CARD_FORMATS = ["multipleChoice", "trueFalse"] as const;
const MOST_SKILLS = 4;
const RECENT_LESSONS = 6;
const NEXT_LESSONS = 3;

type Seen = z.output<typeof roomViewSchema>;

const roomToAskSchema = roomViewSchema
  .omit({ askedItemIds: true, courses: true, hasLessons: true, lastItemIds: true, lessonIds: true })
  .extend({
    /** Lessons of the class to put on the board: its latest first, and then the next ones. */
    lessons: z.array(z.object({ id: z.string(), picture: lessonIconSchema, title: z.string() })),
    /** Null when no skill of the class has a question a card can answer. */
    set: z
      .object({
        questions: z.array(shaped("RoomQuestion")),
        /** Goes back as it is with what the room answered. */
        sealed: z.string(),
        /** The skill it's on, or the planned class whose check it is. */
        skillId: z.string(),
        /** Set when they're a test, which says no answer in front of the class. */
        testId: z.string().optional(),
        title: z.string(),
      })
      .nullable(),
    skills: z.array(z.object({ id: z.string(), name: z.string(), picture: lessonIconSchema })),
    /** With nothing to ask or show yet, the official topic it's at, to have a lesson written about. */
    topic: z.object({ id: z.string(), picture: lessonIconSchema, title: z.string() }).nullable(),
  })
  .meta({ id: "RoomToAsk" });
export type RoomToAsk = z.output<typeof roomToAskSchema>;

/** What a room is told of its class, without what its questions were picked by. */
function tellRoom({
  askedItemIds: _asked,
  courses: _courses,
  hasLessons: _hasLessons,
  lastItemIds: _last,
  lessonIds: _lessons,
  ...told
}: Seen) {
  return told;
}

/** The lessons a class is at, its latest first, and then the next ones, to see what it already knows. */
async function listLessonsNow(room: Seen): Promise<string[]> {
  const given = new Set(room.lessonIds);

  const courses = await Promise.all(
    toIdKey(room.courses.map(({ courseId }) => courseId)).map((id) => getCourseUnits(id)),
  );

  const next = courses.flatMap(({ units }) => {
    const inOrder = units.flatMap(({ lessons }) => lessons.map(({ id }) => id));
    const last = inOrder.findLastIndex((id) => given.has(id));
    return inOrder.slice(last + 1, last + 1 + NEXT_LESSONS);
  });

  return [...new Set([...room.lessonIds.slice(-RECENT_LESSONS).toReversed(), ...next])];
}

/** Questions sealed for the phone. The order of the choices is this set's own, and saved with it. */
function toSet({
  classSubjectId,
  levels,
  questions,
  skillId,
  title,
}: {
  classSubjectId: string;
  levels: ReadonlyMap<string, number>;
  questions: GivenQuestion[];
  skillId: string;
  title: string;
}): RoomToAsk["set"] {
  if (questions.length === 0) {
    return null;
  }

  const content = {
    questions,
    versions: {
      [FIRST_VERSION]: makeVersion({
        assignmentId: crypto.randomUUID(),
        letter: FIRST_VERSION,
        questions,
      }),
    },
  };

  return {
    questions: listAsked({ content }).map((asked) =>
      toRoomQuestion({ ...asked, level: levels.get(asked.question.itemId ?? "") ?? 0 }),
    ),
    sealed: sealRoomSet({ classSubjectId, content, title }),
    skillId,
    title,
  };
}

/** The quick check of a class's own plan: the same five its printed page has. */
async function makePlanSet({
  classSubjectId,
  sessionId,
}: {
  classSubjectId: string;
  sessionId: string;
}): Promise<RoomToAsk["set"]> {
  const answer = await getPlan({ sessionId });

  if (answer.status !== "ready" || answer.data.seen.class.classSubjectId !== classSubjectId) {
    return null;
  }

  const { content, item, shared } = answer.data;

  return content?.hasCheck && shared
    ? toSet({
        classSubjectId,
        levels: new Map(),
        questions: toRoomQuestions({
          check: content.check,
          language: shared.language,
          partCount: Math.max(1, ...content.check.flatMap(({ parts }) => parts)),
          skillIds: await listItemSkills(item.id),
        }),
        skillId: sessionId,
        title: content.plan.title,
      })
    : null;
}

async function makeSet({
  age,
  room: { askedItemIds, classSubjectId, hasProjector },
  skillId,
}: {
  age: number;
  room: Seen;
  skillId: string;
}): Promise<RoomToAsk["set"]> {
  const skill = await readPracticeSkill({
    formats: CARD_FORMATS,
    skillId,
    stages: listStagesToAsk(age),
  });

  if (!skill) {
    return null;
  }

  const { candidates } = skill;
  const levels = new Map(candidates.map(({ difficulty, id }) => [id, difficulty ?? 0]));
  const itemIds = pickRoomItems({ askedItemIds: new Set(askedItemIds), candidates, skillId });
  const copied = await copyBankQuestions(itemIds);

  const questions = copied.flatMap(({ question }) =>
    fitsCard(question) && (hasProjector || fitsChalk(question)) ? [question] : [],
  );

  return toSet({ classSubjectId, levels, questions, skillId, title: skill.name });
}

/** A test given to be answered with cards, as the class is asked it. Null for any other. */
export async function getTestRoom(assignmentId: string): Promise<SchoolAnswer<RoomToAsk | null>> {
  "use cache: private";

  return withData(await askSchool(seeCardTest, { assignmentId }), async (test) => {
    const { classId, classSubjectId, content, takerIds, title } = test;
    const room = await askSchool(seeRoom, { classId, classSubjectId });

    return withData(room, async (seen) => {
      const asked = listAsked({ content }).map((one) => toRoomQuestion({ ...one, level: 0 }));

      return {
        data: {
          ...tellRoom(seen),
          lessons: [],
          set: {
            questions: asked,
            sealed: sealRoomSet({ classSubjectId, content, testId: assignmentId, title }),
            skillId: assignmentId,
            testId: assignmentId,
            title,
          },
          skills: [],
          students: seen.students.filter(({ enrollmentId }) => takerIds.includes(enrollmentId)),
          topic: null,
        },
        status: "ready",
      };
    });
  });
}

/** A class ready to be asked, with its questions already on the teacher's phone. Null in a year that's over. */
export async function getRoom({
  classId,
  classSubjectId,
  sessionId,
  skillId,
}: {
  classId: string;
  classSubjectId?: string;
  /** Asks the quick check of this planned class instead of a skill's questions. */
  sessionId?: string;
  skillId?: string;
}): Promise<SchoolAnswer<RoomToAsk | null>> {
  "use cache: private";

  return withData(
    await askSchool(seeRoom, { classId, classSubjectId }),
    async (room): Promise<SchoolAnswer<RoomToAsk>> => {
      if (!room.hasLessons) {
        return { status: "notFound" };
      }

      const youngest = getYoungest(room);
      // Whoever doesn't read yet is asked with their own lesson on the board, and never with cards.
      const age = isHeardAt(youngest) ? null : youngest;
      const topics = await listTopicsNow(room);

      const language = getTeachingLanguage(room.languages);

      const lessonIds = [
        ...new Set([
          ...(await listLessonsNow(room)),
          ...(await listTopicLessons({ language, topics })),
        ]),
      ];

      const [names, pictures, all] = await Promise.all([
        getLessonNameRows(toIdKey(lessonIds)),
        listLessonPictures(toIdKey(lessonIds)),
        age === null
          ? []
          : listSkillsNow({
              age,
              askedId: skillId,
              formats: CARD_FORMATS,
              lessonIds,
              most: MOST_SKILLS,
              topics,
            }),
      ]);

      const skills = all.flatMap(({ hasQuestions, ...skill }) => (hasQuestions ? [skill] : []));
      const skill = skills.find(({ id }) => id === skillId) ?? skills[0];

      const planned = sessionId
        ? await makePlanSet({ classSubjectId: room.classSubjectId, sessionId })
        : null;

      const set =
        planned ?? (skill && age !== null ? await makeSet({ age, room, skillId: skill.id }) : null);

      const lessons = lessonIds.flatMap((id) => {
        const title = names.find((row) => row.id === id)?.title;
        return title ? [{ id, picture: pictures.get(id) ?? null, title }] : [];
      });

      const [topic] = set === null && lessons.length === 0 ? topics : [];

      return {
        data: {
          ...tellRoom(room),
          lessons,
          set,
          skills,
          topic: topic ? { id: topic.id, picture: topic.picture, title: topic.title } : null,
        },
        status: "ready",
      };
    },
  );
}

export const openRoom = defineSchoolTask({
  input: z.strictObject({
    classId: uuidSchema(),
    classSubjectId: uuidSchema().optional(),
    /** Asks the quick check of this planned class instead of a skill's questions. */
    sessionId: uuidSchema().optional(),
    skillId: uuidSchema().optional(),
  }),
  name: "openRoom",
  output: roomToAskSchema.nullable(),
  run: getRoom,
});

export const openTestRoom = defineSchoolTask({
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "openTestRoom",
  output: roomToAskSchema.nullable(),
  run: ({ assignmentId }) => getTestRoom(assignmentId),
});
