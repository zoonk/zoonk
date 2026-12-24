import "server-only";
import { type z } from "zod";
import {
  getLessonNameRows,
  getLessonSkillRows,
  getSkillNameRows,
  toIdKey,
} from "../../library/_utils/shared-rows";
import { listSkillsToPractice, readPracticeSkill } from "../../library/items/practice-bank";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { nameCourses } from "../classes/name-courses";
import { getCourseUnits } from "../student/get-my-day";
import { seeCardTest } from "../tests/see-card-test";
import { FIRST_VERSION } from "../work/assignment-content";
import { makeVersion } from "../work/make-version";
import { STAGES, isOldEnough } from "../work/old-enough";
import { copyBankQuestions } from "../work/practice-questions";
import { pickStage } from "../work/practice-to-give";
import { pickRoomItems } from "./pick-room-items";
import {
  type RoomQuestion,
  fitsCard,
  fitsChalk,
  listAsked,
  sealRoomSet,
  toRoomQuestion,
} from "./room-set";
import { seeRoom } from "./see-room";

const RECENT_LESSONS = 6;
const NEXT_LESSONS = 3;
const MOST_SKILLS = 6;

/** What a paper card can answer. */
const CARD_FORMATS = ["multipleChoice", "trueFalse"] as const;

type Seen = NonNullable<z.output<typeof seeRoom.output>>;

export type RoomToAsk = Omit<Seen, "askedItemIds" | "courses" | "lessonIds"> & {
  /** Lessons of the class to put on the board: its latest first, and then the next ones. */
  lessons: { id: string; title: string }[];
  /** Null when no skill of the class has a question a card can answer. */
  set: {
    questions: RoomQuestion[];
    sealed: string;
    skillId: string;
    /** Set when they're a test, which says no answer in front of the class. */
    testId?: string;
    title: string;
  } | null;
  skills: { id: string; name: string }[];
};

function getYoungest({ courses }: Seen): number | null {
  return courses.length > 0 ? Math.min(...courses.map(({ age }) => age)) : null;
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

async function listSkills({ age, lessonIds }: { age: number; lessonIds: string[] }) {
  const taught = await getLessonSkillRows(toIdKey(lessonIds));
  const skillIds = toIdKey(taught.map(({ skillId }) => skillId));

  const [names, askable] = await Promise.all([
    getSkillNameRows(skillIds),
    listSkillsToPractice({
      formats: CARD_FORMATS,
      skillIds,
      stages: STAGES.filter((stage) => isOldEnough({ age, stage })),
    }),
  ]);

  const newest = taught.toSorted(
    (a, b) => lessonIds.indexOf(a.lessonId) - lessonIds.indexOf(b.lessonId),
  );

  return [...new Set(newest.map(({ skillId }) => skillId))]
    .filter((id) => askable.has(id))
    .slice(0, MOST_SKILLS)
    .map((id) => ({ id, name: names.find((row) => row.id === id)?.name ?? "" }));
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
  const skill = await readPracticeSkill(skillId);

  if (!skill) {
    return null;
  }

  const candidates = pickStage({
    age,
    candidates: skill.candidates.filter(({ format }) =>
      CARD_FORMATS.some((fits) => fits === format),
    ),
    skillId,
  });

  const levels = new Map(candidates.map(({ difficulty, id }) => [id, difficulty ?? 0]));
  const itemIds = pickRoomItems({ askedItemIds: new Set(askedItemIds), candidates, skillId });
  const copied = await copyBankQuestions(itemIds);

  const questions = copied.flatMap(({ question }) =>
    fitsCard(question) && (hasProjector || fitsChalk(question)) ? [question] : [],
  );

  if (questions.length === 0) {
    return null;
  }

  // The order of the choices is this set's own, and saved with it.
  const seed = crypto.randomUUID();

  const content = {
    questions,
    versions: {
      [FIRST_VERSION]: makeVersion({ assignmentId: seed, letter: FIRST_VERSION, questions }),
    },
  };

  return {
    questions: listAsked({ content }).map((asked) =>
      toRoomQuestion({ ...asked, level: levels.get(asked.question.itemId ?? "") ?? 0 }),
    ),
    sealed: sealRoomSet({ classSubjectId, content, title: skill.name }),
    skillId,
    title: skill.name,
  };
}

/** A test given to be answered with cards, as the class is asked it. Null for any other. */
export async function getTestRoom(assignmentId: string): Promise<SchoolAnswer<RoomToAsk | null>> {
  "use cache: private";

  const answer = await askSchool(seeCardTest, { assignmentId });

  if (answer.status !== "ready" || !answer.data) {
    return answer.status === "ready" ? { data: null, status: "ready" } : answer;
  }

  const { classId, classSubjectId, content, title } = answer.data;
  const room = await askSchool(seeRoom, { classId, classSubjectId });

  if (room.status !== "ready" || !room.data) {
    return room.status === "ready" ? { data: null, status: "ready" } : room;
  }

  const { askedItemIds: _asked, courses: _courses, lessonIds: _lessons, ...rest } = room.data;

  return {
    data: {
      ...rest,
      lessons: [],
      set: {
        questions: listAsked({ content }).map((asked) => toRoomQuestion({ ...asked, level: 0 })),
        sealed: sealRoomSet({ classSubjectId, content, testId: assignmentId, title }),
        skillId: assignmentId,
        testId: assignmentId,
        title,
      },
      skills: [],
    },
    status: "ready",
  };
}

/** A class ready to be asked, with its questions already on the teacher's phone. Null in a year that's over. */
export async function getRoom({
  classId,
  classSubjectId,
  skillId,
}: {
  classId: string;
  classSubjectId?: string;
  skillId?: string;
}): Promise<SchoolAnswer<RoomToAsk | null>> {
  "use cache: private";

  const answer = await askSchool(seeRoom, { classId, classSubjectId });

  if (answer.status !== "ready" || !answer.data) {
    return answer.status === "ready" ? { data: null, status: "ready" } : answer;
  }

  const room = answer.data;
  const { askedItemIds: _asked, courses: _courses, lessonIds: _lessons, ...rest } = room;
  const age = getYoungest(room);
  const lessonIds = await listLessonsNow(room);

  const [names, skills, subjects] = await Promise.all([
    getLessonNameRows(toIdKey(lessonIds)),
    age === null ? [] : listSkills({ age, lessonIds }),
    nameCourses(room.subjects),
  ]);

  const skill = skills.find(({ id }) => id === skillId) ?? skills[0];

  return {
    data: {
      ...rest,
      lessons: lessonIds.flatMap((id) => {
        const title = names.find((row) => row.id === id)?.title;
        return title ? [{ id, title }] : [];
      }),
      set: skill && age !== null ? await makeSet({ age, room, skillId: skill.id }) : null,
      skills,
      subjects,
    },
    status: "ready",
  };
}
