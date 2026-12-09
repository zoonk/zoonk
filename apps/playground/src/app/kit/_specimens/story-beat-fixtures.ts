import { type StoryBeat } from "@zoonk/learn/session/story/story-beats";

export const DONE: StoryBeat = {
  brainPower: 12,
  correct: 8,
  id: "done:lesson",
  kind: "done",
  marks: ["right", "right", "right", "right", "right", "wrong", "right", "right", "wrong", "right"],
  netScore: null,
  seconds: 372,
  taskKind: "learn",
  total: 10,
};

const LEVEL: StoryBeat = {
  brainPower: 1240,
  color: "yellow",
  id: "level",
  kind: "level",
  level: 3,
};

const ENERGY: StoryBeat = { id: "energy", kind: "energy", reached: 80 };

export const MISSION: StoryBeat = {
  bonus: { amount: 20, paid: false },
  completed: ["somethingNew"],
  id: "missions",
  kind: "missions",
  offered: [
    { done: 1, kind: "review", status: "done", total: 1 },
    { done: 1, kind: "somethingNew", status: "done", total: 1 },
    { done: 0, kind: "practice", minutes: 6, status: "todo", total: 1 },
  ],
};

const MISSIONS_ALL: StoryBeat = {
  bonus: { amount: 20, paid: true },
  completed: ["practice"],
  id: "missions-all",
  kind: "missions",
  offered: [
    { done: 1, kind: "review", status: "done", total: 1 },
    { done: 1, kind: "somethingNew", status: "done", total: 1 },
    { done: 1, kind: "practice", status: "done", total: 1 },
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

export const CERTIFICATE: Extract<StoryBeat, { kind: "certificate" }>["certificate"] = {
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
  chapterId: "50000000-0000-4000-8000-000000000001",
  id: "chapter",
  kind: "chapter",
  lessons: 6,
  title: "Atoms and what they're made of",
};

export const BEATS: Readonly<Record<string, readonly StoryBeat[]>> = {
  belt: [BELT],
  certificate: [CERTIFICATE_BEAT],
  chapter: [CHAPTER],
  "chapter-uncounted": [{ ...CHAPTER, id: "chapter:uncounted", lessons: undefined }],
  "done-hard": [{ ...DONE, brainPower: 4, correct: 3, id: "done:hard", marks: undefined }],
  "done-lesson": [DONE],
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
      correct: 6,
      id: "duel",
      kind: "duelOutcome",
      outcome: "won",
      passMark: 5,
      seconds: 240,
    },
  ],
  "duel-wins": [
    {
      answered: 8,
      badgeId: "9d3e0b2a-8e3f-4c73-9b90-3f4b5c6d7e8f",
      brainPower: 200,
      correct: 7,
      id: "duel-wins",
      kind: "duelOutcome",
      outcome: "won",
      passMark: 5,
      seconds: 240,
      wins: 5,
    },
  ],
  energy: [ENERGY],
  glasses: [GLASSES],
  level: [LEVEL],
  mission: [MISSION],
  "missions-all": [MISSIONS_ALL],
  stage: [BUDDY_STAGE],
};

export const LONG: readonly StoryBeat[] = [
  DONE,
  LEVEL,
  ENERGY,
  MISSIONS_ALL,
  BELT,
  CERTIFICATE_BEAT,
  CHAPTER,
];
