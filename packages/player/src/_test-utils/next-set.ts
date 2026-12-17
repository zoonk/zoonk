import { type GoalNextSet } from "@zoonk/learn/session/set-stops";

const LESSON_ID = crypto.randomUUID();

/** A goal's first set of one lesson, which comes next. */
export const LESSON_STOP: GoalNextSet["set"]["stops"][number] = {
  answeredShare: 0,
  big: false,
  blockId: null,
  canSkip: true,
  fullPaper: false,
  hold: null,
  key: `lesson:${LESSON_ID}`,
  kind: "lesson",
  lessonId: LESSON_ID,
  minutes: 6,
  number: null,
  planItemId: null,
  questions: null,
  sessionId: null,
  status: "todo",
  summary: null,
  title: "Photosynthesis",
  wait: null,
};

export const LESSON_NEXT: GoalNextSet = {
  datedMock: null,
  exam: null,
  following: null,
  nextKey: LESSON_STOP.key,
  review: null,
  set: {
    id: "289775ed-1f10-4589-9c4d-e429b219deaa",
    kind: "lessons",
    stops: [LESSON_STOP],
    title: "Plants",
  },
  status: "set",
};
