"use client";

import { ChallengeScreen } from "@zoonk/learn/challenge/challenge-screen";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { ADAPTERS } from "../../design/moments/celebration-specimens";
import { STAGE_FIGHT } from "./duel-fixtures";

type ScreenProps = React.ComponentProps<typeof ChallengeScreen>;
type Challenge = ScreenProps["challenge"];

const TOPICS: Challenge["topics"] = [
  { name: "The ground state", subject: "Quantum physics" },
  { name: "Energy levels", subject: "Quantum physics" },
  { name: "Photons and color", subject: "Quantum physics" },
  { name: "Scientific notation", subject: "Math for physics" },
];

const FIGHT: Challenge = {
  access: "open",
  blockId: "block",
  call: null,
  goalId: "goal",
  kind: "boss",
  locked: false,
  minutes: 9,
  passMark: STAGE_FIGHT.passMark,
  planItemId: "item",
  questions: STAGE_FIGHT.questions,
  recordings: 0,
  reinforcementLessons: 0,
  rematch: false,
  result: null,
  reward: { badge: true, brainPower: STAGE_FIGHT.brainPower, glasses: null },
  stage: 1,
  status: "ready",
  title: "Foundations",
  topics: TOPICS,
};

const STATES: Readonly<Record<string, Challenge>> = {
  listening: { ...FIGHT, recordings: 3 },
  rematch: { ...FIGHT, rematch: true, result: { correct: 3, passed: false, total: 6 } },
  stage: FIGHT,
  won: { ...FIGHT, result: { correct: 5, passed: true, total: 6 }, status: "done" },
};

const HREFS = { exit: "/kit", open: "/kit?piece=duel&state=won" };

const ACTIONS: ScreenProps["actions"] = { start: async () => "failed" };

export function DuelIntroSpecimen({ state }: { state: string }) {
  const challenge = STATES[state] ?? FIGHT;

  return (
    <LearnProvider adapters={ADAPTERS}>
      <ChallengeScreen actions={ACTIONS} challenge={challenge} hrefs={HREFS} soundsEnabled />
    </LearnProvider>
  );
}
