import { type StudySessionBlock } from "@zoonk/db";
import { type ExamDayChecklistItem } from "../exams/mocks/mock-contract";
import { type TrueFalseLabels } from "../library/exams/true-false-labels";
import { type BlockCheckpoint } from "../sessions/block-payload";
import { isTricksterDuel } from "../sessions/brain-power";
import { type CheckpointReviewAnswer } from "../sessions/completion-contract";
import { type StudyBlockQuestion } from "../sessions/study-block-question";
import { type CheckpointReward } from "./checkpoint-reward";

export type CheckpointQuestion = StudyBlockQuestion;

export type CheckpointPhase = { index: number; name: string };

export type DuelDecision = "lost" | "won";

export function getDuelDecision({
  answered,
  correct,
  kind,
  passMark,
  questions,
  weeklyActivity,
}: Pick<BlockCheckpoint, "kind" | "passMark" | "weeklyActivity"> & {
  /** Questions answered, each once. */
  answered: number;
  correct: number;
  /** The duel's questions, asked or not. */
  questions: number;
}): DuelDecision | null {
  if (!isTricksterDuel({ kind, weeklyActivity }) || passMark <= 0) {
    return null;
  }

  if (correct >= passMark) {
    return "won";
  }

  const missed = answered - correct;
  return missed > 0 && questions - missed < passMark ? "lost" : null;
}

export type CheckpointView = Pick<
  BlockCheckpoint,
  "kind" | "mock" | "rematch" | "timeLimitMinutes" | "weeklyActivity"
> & {
  /** Saved verdicts include answered questions whose content was removed from the bank. */
  answeredQuestions?: { isCorrect: boolean; itemId: string }[];
  blockId: string;
  /** This attempt ended neutrally because none of its remaining questions could be asked. */
  endedWithoutQuestions?: boolean;
  checklist: ExamDayChecklistItem[];
  nextPhase: CheckpointPhase | null;
  passMark: number;
  phase: CheckpointPhase | null;
  planItemId: string | null;
  questions: CheckpointQuestion[];
  reinforcementLessons: number;
  result: {
    answers?: CheckpointReviewAnswer[];
    brainPower?: number;
    correct: number;
    passed: boolean;
    total: number;
    wins?: number;
  } | null;
  /** A lost fight: open to try again now, passed after a later win; null otherwise. */
  retry: "open" | "passed" | null;
  reward: CheckpointReward;
  sessionId: string;
  status: StudySessionBlock["status"];
  title: string | null;
  trueFalseLabels: TrueFalseLabels;
};
