import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  getLessonNameRows,
  getLessonSkillRows,
  getSkillNameRows,
  toIdKey,
} from "../../library/_utils/shared-rows";
import { listSkillsToPractice } from "../../library/items/practice-bank";
import { listWrittenLessons } from "../../library/lessons/list-written-lessons";
import { isSharedLesson, readLessonStage } from "../../library/lessons/read-lesson-stage";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { defineSchoolTask } from "../phone/define-school-task";
import {
  type TextToRead,
  listTextsFor,
  readReadingText,
  textToReadSchema,
} from "../reading/reading-texts";
import { getCourseUnits } from "../student/get-my-day";
import { draftExams, examToGiveSchema } from "../tests/official-exams";
import { seeRubrics } from "../writing/see-rubrics";
import { STAGES, isOldEnough } from "./old-enough";
import { getPracticeToGive, practiceToGiveSchema } from "./practice-to-give";
import { seeToGive, toGiveSchema } from "./see-to-give";

const MOST_LESSONS = 3;
/** Practice is offered on what the class did lately, newest first. */
const RECENT_LESSONS = 6;
const MOST_SKILLS = 6;

type Room = NonNullable<z.output<typeof seeToGive.output>>;

const giveRoomSchema = toGiveSchema.omit({
  askedItemIds: true,
  courses: true,
  gradeKeys: true,
  lessonIds: true,
  newLessonIds: true,
  ownLessonIds: true,
  place: true,
});

const giveMenuSchema = giveRoomSchema.extend({
  /** The official exams this class sits, those with something to ask. */
  exams: z.array(examToGiveSchema),
  /** Lessons, practice and questions about earlier years all come from one. */
  hasCourse: z.boolean(),
  lessons: z.array(z.object({ id: z.string(), minutes: z.number(), title: z.string() })),
  skills: z.array(z.object({ id: z.string(), name: z.string() })),
});

/** Null for whoever may not give work here, or a year that's over. */
export type GiveMenu = z.output<typeof giveMenuSchema>;

function toRoom({
  askedItemIds: _asked,
  courses: _courses,
  gradeKeys: _grades,
  lessonIds: _lessons,
  newLessonIds: _new,
  ownLessonIds: _own,
  place: _place,
  ...room
}: Room) {
  return room;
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

  const room = answer.data;
  const given = new Set(room.lessonIds);
  const age = getOldest(room);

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

  const own = await listWrittenLessons(room.ownLessonIds.filter((id) => !given.has(id)));

  const recent = room.lessonIds.slice(-RECENT_LESSONS);
  const taught = await getLessonSkillRows(toIdKey(recent));
  const skillIds = toIdKey(taught.map(({ skillId }) => skillId));

  const [exams, names, askable] = await Promise.all([
    draftExams(room),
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
      exams: exams.map((exam) => examToGiveSchema.parse(exam)),
      hasCourse: room.courses.length > 0,
      lessons: [
        ...own.filter(({ stage }) => age !== null && isOldEnough({ age, stage })),
        ...lessons,
      ],
      skills: [...new Set(newest.map(({ skillId }) => skillId))]
        .filter((id) => askable.has(id))
        .slice(0, MOST_SKILLS)
        .map((id) => ({ id, name: names.find((row) => row.id === id)?.name ?? "" })),
    },
    status: "ready",
  };
}

const chosenSchema = giveRoomSchema.extend({
  /** False when some are too young for it: `students` then has only the others. */
  isForAll: z.boolean(),
  /** Null when what was asked for can't be given to this class. */
  what: z
    .discriminatedUnion("kind", [
      z.object({
        kind: z.literal("lesson"),
        lessonId: z.string(),
        minutes: z.number(),
        title: z.string(),
      }),
      practiceToGiveSchema.extend({ kind: z.literal("practice") }),
      textToReadSchema.extend({ kind: z.literal("readAloud") }),
    ])
    .nullable(),
});
export type ToGive = z.output<typeof chosenSchema>;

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

  const answer = await askSchool(seeToGive, { classSubjectId });

  if (answer.status !== "ready" || !answer.data) {
    return answer.status === "ready" ? { data: null, status: "ready" } : answer;
  }

  const room = answer.data;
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
}

/** What this class could read aloud, the easiest first. Null where the school doesn't listen. */
export async function getTextsToGive({
  classSubjectId,
}: {
  classSubjectId: string;
}): Promise<SchoolAnswer<TextToRead[] | null>> {
  "use cache: private";

  const answer = await askSchool(seeToGive, { classSubjectId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: room } = answer;
  const age = room && getOldest(room);

  return {
    data: room?.canListen
      ? await listTextsFor({ age: age ?? null, languages: [...room.languages].toSorted() })
      : null,
    status: "ready",
  };
}

/** What a text could be read for in this class. */
export async function getRubrics({ classSubjectId }: { classSubjectId: string }) {
  "use cache: private";

  return askSchool(seeRubrics, { classSubjectId });
}

const inSubject = z.strictObject({ classSubjectId: uuidSchema() });

export const openGiveMenu = defineSchoolTask({
  input: inSubject,
  name: "openGiveMenu",
  output: giveMenuSchema.nullable(),
  run: getGiveMenu,
});

/** One of `lessonId`, `skillId` and `textId`, looked at before it's given with `giveWork`. */
export const openToGive = defineSchoolTask({
  input: inSubject.extend({
    lessonId: uuidSchema().optional(),
    /** Whom the teacher has in mind. */
    personIds: z.array(uuidSchema()).optional(),
    skillId: uuidSchema().optional(),
    textId: uuidSchema().optional(),
  }),
  name: "openToGive",
  output: chosenSchema.nullable(),
  run: getToGive,
});

export const listTextsToGive = defineSchoolTask({
  input: inSubject,
  name: "listTextsToGive",
  /** Null where the school doesn't listen. */
  output: z.object({ texts: z.array(textToReadSchema).nullable() }),
  run: async (asked) => {
    const answer = await getTextsToGive(asked);
    return answer.status === "ready" ? { data: { texts: answer.data }, status: "ready" } : answer;
  },
});
