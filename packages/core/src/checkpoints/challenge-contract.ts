import { type CefrLevel } from "@zoonk/utils/cefr";
import { type CheckpointKind, type WeeklyActivity } from "../sessions/brain-power";
import { type CheckpointPhase } from "./checkpoint-contract";
import { type CheckpointReward } from "./checkpoint-reward";

export const CHALLENGE_STATUSES = ["done", "plusRequired", "ready", "started", "upcoming"] as const;

export type ChallengeStatus = (typeof CHALLENGE_STATUSES)[number];

export type ChallengeTopic = { name: string; subject: string | null };

/** Goal labels use targetLanguage; descriptions use the learner's language. Null goals mean the call is not written yet. */
export type ChallengeCall = {
  characterName?: string;
  topics?: string[];
  goals: { description: string; label: string }[] | null;
  level: CefrLevel;
  /** Minutes of talk, without the intro and the feedback around it. */
  minutes: number;
  targetLanguage: string;
  title: string | null;
};

export type ChallengeView = {
  access: "open" | "plusRequired";
  blockId: string | null;
  call: ChallengeCall | null;
  /** The challenge needs Plus to start; content and completed results remain visible. */
  locked: boolean;
  goalId: string;
  kind: CheckpointKind;
  /** About how long it takes; null while size is unknown. */
  minutes: number | null;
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
  weeklyActivity?: WeeklyActivity;
  status: ChallengeStatus;
  title: string;
  /** Plan-ordered topics; empty for language calls. */
  topics: ChallengeTopic[];
};

export type ChallengeDestination = { blockId: string; sessionId: string };
