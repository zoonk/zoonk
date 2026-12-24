import "server-only";
import { type z } from "zod";
import {
  getLessonNameRows,
  getLessonSkillRows,
  getSkillNameRows,
  toIdKey,
} from "../../library/_utils/shared-rows";
import { listSkillsToPractice } from "../../library/items/practice-bank";
import { isSharedLesson, readLessonStage } from "../../library/lessons/read-lesson-stage";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { nameCourse } from "../classes/name-courses";
import { getCourseUnits } from "../student/get-my-day";
import { STAGES, isOldEnough } from "./old-enough";
import { type PracticeToGive, getPracticeToGive } from "./practice-to-give";
import { seeToGive } from "./see-to-give";

const MOST_LESSONS = 3;
/** Practice is offered on what the class did lately, newest first. */
const RECENT_LESSONS = 6;
const MOST_SKILLS = 6;

type Room = NonNullable<z.output<typeof seeToGive.output>>;

type GiveRoom = Omit<Room, "askedItemIds" | "courses" | "lessonIds" | "newLessonIds">;

/** Null for whoever may not give work here, or a year that's over. */
export type GiveMenu = GiveRoom & {
  lessons: { id: string; minutes: number; title: string }[];
  skills: { id: string; name: string }[];
};

function toRoom({
  askedItemIds: _asked,
  courses: _courses,
  lessonIds: _lessons,
  newLessonIds: _new,
  ...room
}: Room) {
  return room;
}

/** The youngest of the class, whom everything given to all of it must suit. */
export function getYoungest({ courses }: Pick<Room, "courses">): number | null {
  return courses.length > 0 ? Math.min(...courses.map(({ age }) => age)) : null;
}

/** What a teacher could give next: the course's next lessons, and practice on what they did lately. */
export async function getGiveMenu({
  classSubjectId,
}: {
  classSubjectId: string;
}): Promise<SchoolAnswer<GiveMenu | null>> {
  "use cache: private";

  const answer = await askSchool(seeToGive, { classSubjectId });

  if (answer.status !== "ready" || !answer.data) {
    return answer.status === "ready" ? { data: null, status: "ready" } : answer;
  }

  const room = await nameCourse(answer.data);
  const given = new Set(room.lessonIds);
  const age = getYoungest(room);

  const courses = await Promise.all(
    toIdKey(room.courses.map(({ courseId }) => courseId)).map((id) => getCourseUnits(id)),
  );

  const lessons = courses
    .filter(({ stage }) => age !== null && isOldEnough({ age, stage }))
    .flatMap(({ units }) => {
      const inOrder = units.flatMap((unit) => unit.lessons);
      const last = inOrder.findLastIndex(({ id }) => given.has(id));
      return inOrder.slice(last + 1, last + 1 + MOST_LESSONS);
    });

  const recent = room.lessonIds.slice(-RECENT_LESSONS);
  const taught = await getLessonSkillRows(toIdKey(recent));
  const skillIds = toIdKey(taught.map(({ skillId }) => skillId));

  const [names, askable] = await Promise.all([
    getSkillNameRows(skillIds),
    age === null
      ? new Set<string>()
      : listSkillsToPractice({
          skillIds,
          stages: STAGES.filter((stage) => isOldEnough({ age, stage })),
        }),
  ]);

  const newest = taught.toSorted((a, b) => recent.indexOf(b.lessonId) - recent.indexOf(a.lessonId));

  return {
    data: {
      ...toRoom(room),
      lessons,
      skills: [...new Set(newest.map(({ skillId }) => skillId))]
        .filter((id) => askable.has(id))
        .slice(0, MOST_SKILLS)
        .map((id) => ({ id, name: names.find((row) => row.id === id)?.name ?? "" })),
    },
    status: "ready",
  };
}

export type ToGive = GiveRoom & {
  /** Null when what was asked for can't be given to this class. */
  what:
    | { kind: "lesson"; lessonId: string; minutes: number; title: string }
    | ({ kind: "practice" } & PracticeToGive)
    | null;
};

/** Only what `giveWork` would take: a lesson someone keeps to themselves has no name here. */
async function findLessonToGive({ age, lessonId }: { age: number; lessonId: string }) {
  const [isShared, stage] = await Promise.all([
    isSharedLesson(lessonId),
    readLessonStage(lessonId),
  ]);

  if (!isShared || !isOldEnough({ age, stage })) {
    return null;
  }

  const [lesson] = await getLessonNameRows([lessonId]);
  return lesson ?? null;
}

/** One lesson, or practice on one skill, ready to give with a press. */
export async function getToGive({
  classSubjectId,
  lessonId,
  skillId,
}: {
  classSubjectId: string;
  lessonId?: string;
  skillId?: string;
}): Promise<SchoolAnswer<ToGive | null>> {
  "use cache: private";

  const answer = await askSchool(seeToGive, { classSubjectId });

  if (answer.status !== "ready" || !answer.data) {
    return answer.status === "ready" ? { data: null, status: "ready" } : answer;
  }

  const room = await nameCourse(answer.data);
  const age = getYoungest(room);

  if (skillId && age !== null) {
    const { askedItemIds } = room;
    const practice = await getPracticeToGive({ age, askedItemIds, skillId });

    return {
      data: { ...toRoom(room), what: practice && { kind: "practice", ...practice } },
      status: "ready",
    };
  }

  const lesson = lessonId && age !== null ? await findLessonToGive({ age, lessonId }) : null;

  return {
    data: {
      ...toRoom(room),
      what: lesson && {
        kind: "lesson",
        lessonId: lesson.id,
        minutes: lesson.estimatedMinutes,
        title: lesson.title,
      },
    },
    status: "ready",
  };
}
