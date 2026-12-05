"use client";

import { ChallengeScreen } from "@zoonk/learn/challenge/challenge-screen";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { ADAPTERS } from "../../design/moments/celebration-specimens";
import { DUEL_SIZES } from "./duel-fixtures";

type ScreenProps = React.ComponentProps<typeof ChallengeScreen>;
type Challenge = ScreenProps["challenge"];

const TOPICS: Challenge["topics"] = [
  { name: "The ground state", subject: "Quantum physics" },
  { name: "Energy levels", subject: "Quantum physics" },
  { name: "Photons and color", subject: "Quantum physics" },
  { name: "Scientific notation", subject: "Math for physics" },
];

const PHASE: Challenge = {
  access: "open",
  blockId: "block",
  call: null,
  canMove: false,
  date: "2026-12-02",
  estimatedMinutes: 9,
  examName: null,
  fullLength: false,
  goalId: "goal",
  kind: "boss",
  leftOut: [],
  locked: false,
  minutes: 9,
  mock: false,
  netScored: false,
  number: 1,
  passMark: DUEL_SIZES.phase.passMark,
  phase: { index: 0, name: "Foundations" },
  planItemId: "item",
  questions: DUEL_SIZES.phase.questions,
  recordings: 0,
  reinforcementLessons: 0,
  rematch: false,
  result: null,
  reward: {
    badge: true,
    brainPower: DUEL_SIZES.phase.brainPower,
    glasses: null,
    phaseComplete: true,
  },
  sections: [],
  startTime: null,
  status: "ready",
  timeZone: null,
  title: "Foundations",
  today: "2026-12-02",
  topics: TOPICS,
  waitReason: null,
  written: [],
  wrongPenalty: 0,
};

const WEEKLY: Challenge = {
  ...PHASE,
  canMove: true,
  kind: "weekly",
  passMark: DUEL_SIZES.weekly.passMark,
  phase: null,
  questions: DUEL_SIZES.weekly.questions,
  reward: {
    badge: false,
    brainPower: DUEL_SIZES.weekly.brainPower,
    glasses: null,
    phaseComplete: false,
  },
  weeklyActivity: "trickster",
};

const STATES: Readonly<Record<string, Challenge>> = {
  listening: { ...PHASE, recordings: 3 },
  phase: PHASE,
  rematch: { ...PHASE, rematch: true, result: { correct: 5, passed: false, total: 9 } },
  tried: {
    ...PHASE,
    reinforcementLessons: 2,
    result: { correct: 5, passed: false, total: 9 },
    status: "tried",
  },
  upcoming: { ...PHASE, blockId: null, date: "2026-12-05", status: "upcoming" },
  weekly: WEEKLY,
  "weekly-rematch": {
    ...WEEKLY,
    canMove: false,
    rematch: true,
    result: { correct: 2, passed: false, total: 4 },
  },
  won: { ...PHASE, result: { correct: 8, passed: true, total: 9 }, status: "done" },
};

const HREFS = { exit: "/kit", open: "/kit?piece=duel&state=won" };

const ACTIONS: ScreenProps["actions"] = {
  mockWriting: {
    read: async () => ({ generationId: null, namespace: null, status: "none" }),
    written: () => null,
  },
  move: async () => "failed",
  start: async () => "failed",
  undoMove: async () => false,
};

export function DuelIntroSpecimen({ state }: { state: string }) {
  const challenge = STATES[state] ?? PHASE;

  return (
    <LearnProvider adapters={ADAPTERS}>
      <ChallengeScreen
        actions={ACTIONS}
        challenge={challenge}
        hrefs={HREFS}
        moved={null}
        soundsEnabled
      />
    </LearnProvider>
  );
}
