import { type CefrLevel } from "@zoonk/utils/cefr";
import { type ExamAreaColorKey } from "../exams/exam-area-colors";
import { type MockLeftOut } from "../exams/mocks/mock-view-contract";
import { type MockDayWrittenPart } from "../exams/mocks/written-parts";
import { type CheckpointKind, type WeeklyActivity } from "../sessions/brain-power";
import { type CheckpointPhase } from "./checkpoint-contract";
import { type CheckpointReward } from "./checkpoint-reward";

/** `tried` retries tomorrow; `queued` is retained for older clients and is never returned. `waiting` preserves its pending item and saved day. */
export const CHALLENGE_STATUSES = [
  "done",
  "plusRequired",
  "queued",
  "ready",
  "started",
  "tried",
  "upcoming",
  "waiting",
] as const;

export type ChallengeStatus = (typeof CHALLENGE_STATUSES)[number];

export type ChallengeSection = {
  colorKey: ExamAreaColorKey | null;
  index: number;
  minutes: number;
  name: string | null;
  questions: number;
  tools: string | null;
};

export type ChallengeTopic = { name: string; subject: string | null };

/** Goal labels use targetLanguage; descriptions use the learner's language. Null goals/title mean the call is not written yet. */
export type ChallengeCall = {
  characterName?: string;
  goals: { description: string; label: string }[] | null;
  level: CefrLevel;
  /** Minutes of talk, without the intro and the feedback around it. */
  minutes: number;
  targetLanguage: string;
  title: string | null;
};

export function getChallengeAccess({
  plusRequired,
  preparing,
}: {
  plusRequired: boolean;
  preparing?: boolean;
}) {
  if (plusRequired) {
    return "plusRequired";
  }

  return preparing ? "preparing" : "open";
}

export type ChallengeView = {
  access: "open" | "preparing" | "plusRequired";
  /** Today's block for it, or the last one it was played in; null before its day. */
  blockId: string | null;
  call: ChallengeCall | null;
  /** Real learner pace, capped at minutes; defaults to exam pace and is null when size is unknown. */
  estimatedMinutes: number | null;
  /** The challenge needs Plus to start; content and completed results remain visible. */
  locked: boolean;
  fullLength: boolean;
  goalId: string;
  kind: CheckpointKind;
  /** Mock clock limit or estimated checkpoint time; null while size is unknown. */
  minutes: number | null;
  mock: boolean;
  leftOut: MockLeftOut[];
  netScored: boolean;
  number: number | null;
  /** Questions needed to win, or goals for a phase call; null while unknown or inapplicable. */
  passMark: number | null;
  phase: CheckpointPhase | null;
  planItemId: string;
  /** The stored question count; null before it is known, 0 for a call or known empty challenge. */
  questions: number | null;
  /** Null before recording selection; zero for text questions or no known recording offer. */
  recordings: number | null;
  rematch: boolean;
  reinforcementLessons: number;
  /** Null before the first try. */
  result: { correct: number; passed: boolean; total: number } | null;
  reward: CheckpointReward;
  sections: ChallengeSection[];
  weeklyActivity?: WeeklyActivity;
  /** The share of a right answer each wrong one takes away; 0 where wrong answers cost nothing. */
  wrongPenalty: number;
  written: MockDayWrittenPart[];
  status: ChallengeStatus;
  title: string;
  /** Plan-ordered topics; empty for mocks and language calls. */
  topics: ChallengeTopic[];
};

export type ChallengeDestination = {
  blockId: string;
  kind: "checkpoint" | "mock";
  sessionId: string;
};
