import { type GoalNextStudy } from "@zoonk/learn/session/set-stops";

const LESSON_ID = crypto.randomUUID();

/** A goal's first block of one lesson, which comes next. */
export const LESSON_STOP: GoalNextStudy["block"]["stops"][number] = {
  answeredShare: 0,
  blockId: null,
  canSkip: true,
  characterName: null,
  closes: null,
  fullPaper: false,
  hold: null,
  key: `lesson:${LESSON_ID}`,
  kind: "lesson",
  lessonId: LESSON_ID,
  line: null,
  minutes: 6,
  number: null,
  picture: null,
  planItemId: null,
  practiceKey: null,
  questions: null,
  sessionId: null,
  stage: null,
  status: "todo",
  summary: null,
  title: "Photosynthesis",
  wait: null,
};

export const LESSON_NEXT: GoalNextStudy = {
  block: { kind: "lessons", stops: [LESSON_STOP], subject: null, title: "Plants" },
  datedMock: null,
  exam: null,
  following: null,
  mistakes: null,
  nextKey: LESSON_STOP.key,
  returning: null,
  review: null,
  stage: null,
  status: "study",
};
