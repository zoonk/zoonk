import { type StoryBeat } from "@zoonk/learn/session/story/story-beats";
import { readBeat, readGoalNext } from "./next-fixtures";

export const DONE: Extract<StoryBeat, { kind: "done" }> = {
  brainPower: 12,
  correct: 8,
  id: "done:lesson",
  kind: "done",
  marks: ["right", "right", "right", "right", "right", "wrong", "right", "right", "wrong", "right"],
  netScore: null,
  stage: null,
  taskKind: "learn",
  total: 10,
};

const WRONG_EVERY = 7;

const MANY_MARKS = Array.from({ length: 30 }, (_, index) =>
  index % WRONG_EVERY === 3 ? "wrong" : "right",
);

const LEVEL: StoryBeat = {
  brainPower: 1240,
  color: "yellow",
  id: "level",
  kind: "level",
  level: 3,
};

const ENERGY: StoryBeat = {
  change: { after: 80, before: 62 },
  id: "energy",
  kind: "energy",
  reached: 80,
};

const MISSION: StoryBeat = {
  completed: ["somethingNew"],
  id: "missions",
  kind: "missions",
  offered: [
    { done: 1, kind: "review", status: "done", total: 1 },
    { done: 1, kind: "somethingNew", status: "done", total: 1 },
    { done: 0, kind: "practice", status: "todo", total: 1 },
  ],
};

const BELT: StoryBeat = {
  id: "milestone:belt",
  key: "orange",
  kind: "milestone",
  milestoneId: "40000000-0000-4000-8000-000000000001",
  milestoneKind: "belt",
  shownAt: null,
};

const GLASSES: StoryBeat = {
  id: "milestone:glasses",
  key: "star",
  kind: "milestone",
  milestoneId: "40000000-0000-4000-8000-000000000002",
  milestoneKind: "glasses",
  shownAt: null,
};

const BUDDY_STAGE: StoryBeat = {
  id: "milestone:stage",
  key: "2",
  kind: "milestone",
  milestoneId: "40000000-0000-4000-8000-000000000003",
  milestoneKind: "buddyStage",
  shownAt: null,
};

const CERTIFICATE: Extract<StoryBeat, { kind: "certificate" }>["certificate"] = {
  audience: null,
  canDo: [],
  category: "science",
  code: "ZK7Q2M9X4T",
  completedOn: "2026-12-01",
  courseId: "30000000-0000-4000-8000-000000000001",
  courseLevel: "beginner",
  kind: "course",
  language: "en",
  lessonsStudied: 42,
  lessonsTestedOut: 3,
  level: null,
  locked: true,
  minutes: 380,
  recipientName: "Ana Souza",
  shownAt: null,
  targetLanguage: null,
  title: "Chemistry: the basics",
  topics: ["Atoms", "Bonds", "Reactions"],
};

const CERTIFICATE_BEAT: StoryBeat = {
  certificate: CERTIFICATE,
  code: CERTIFICATE.code,
  id: "certificate",
  kind: "certificate",
  shownAt: null,
};

const CHAPTER: StoryBeat = {
  id: "chapter",
  kind: "chapter",
  title: "Atoms and what they're made of",
};

const WEEK_ASK = readBeat("reminder-ask", "week");

const WEEK_ASK_SUNDAY: StoryBeat = {
  ...WEEK_ASK,
  days: WEEK_ASK.days.map((day, index) => ({
    ...day,
    studied: index === WEEK_ASK.days.length - 1,
  })),
  id: "week:sunday",
  today: WEEK_ASK.days.at(-1)?.date ?? WEEK_ASK.today,
};

function nextLevel(name: string): StoryBeat {
  const next = readGoalNext(name);

  if (next?.status !== "finished" || !next.offer) {
    throw new Error(`The ${name} goal offers nothing`);
  }

  return { id: name, kind: "nextLevel", offer: next.offer };
}

export const BEATS: Readonly<Record<string, readonly StoryBeat[]>> = {
  belt: [BELT],
  certificate: [CERTIFICATE_BEAT],
  chapter: [CHAPTER],
  "done-hard": [{ ...DONE, brainPower: 4, correct: 3, id: "done:hard", marks: undefined }],
  "done-lesson": [DONE],
  "done-long": [
    { ...DONE, brainPower: 1240, correct: 26, id: "done:long", marks: MANY_MARKS, total: 30 },
  ],
  "done-practice": [
    { ...DONE, id: "done:practice", marks: undefined, netScore: 7, taskKind: "practice" },
  ],
  "done-read": [{ ...DONE, correct: 0, id: "done:read", marks: undefined, total: 0 }],
  "done-review": [
    { ...DONE, id: "done:review", marks: undefined, mistakesFixed: 3, taskKind: "review" },
  ],
  duel: [
    {
      answered: 8,
      badgeId: null,
      brainPower: 200,
      completes: null,
      correct: 6,
      id: "duel",
      kind: "duelOutcome",
      outcome: "won",
      passMark: 5,
    },
  ],
  "duel-lost": [
    {
      answered: 8,
      badgeId: null,
      brainPower: 0,
      completes: null,
      correct: 3,
      id: "duel-lost",
      kind: "duelOutcome",
      outcome: "lost",
      passMark: 5,
    },
  ],
  "duel-wins": [
    {
      answered: 8,
      badgeId: "9d3e0b2a-8e3f-4c73-9b90-3f4b5c6d7e8f",
      brainPower: 200,
      completes: null,
      correct: 7,
      id: "duel-wins",
      kind: "duelOutcome",
      outcome: "won",
      passMark: 5,
      wins: 5,
    },
  ],
  energy: [ENERGY],
  glasses: [GLASSES],
  "lesson-stage": [readBeat("plain-lesson", "done")],
  level: [LEVEL],
  mission: [MISSION],
  "next-aim": [nextLevel("finished-aim")],
  "next-level": [nextLevel("finished-level")],
  "next-related": [nextLevel("finished-related")],
  "set-done": [readBeat("block-done", "block")],
  "set-done-one": [readBeat("next-level", "block")],
  "set-done-skipped": [readBeat("block-done-skipped-and-known", "block")],
  stage: [BUDDY_STAGE],
  "stage-beaten": [readBeat("duel-won", "duelOutcome")],
  "stage-won": [readBeat("stage-won-by-practice", "stageWon")],
  week: [readBeat("first-lesson-of-the-day", "week")],
  "week-ask": [WEEK_ASK],
  "week-ask-sunday": [WEEK_ASK_SUNDAY],
};

/** Every screen a story can have, in the order core sends them. */
export const EVERY: readonly StoryBeat[] = [
  DONE,
  readBeat("reminder-ask", "week"),
  LEVEL,
  ENERGY,
  MISSION,
  BELT,
  CERTIFICATE_BEAT,
  CHAPTER,
  readBeat("block-done", "block"),
];
