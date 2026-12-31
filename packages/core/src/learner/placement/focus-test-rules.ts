import { ANSWERS_PER_TOPIC } from "./full-focus-search";

export const FIRST_FOCUS_QUESTIONS = 6;
const FULL_FOCUS_QUESTIONS = 30;

/** Shorter than twice the quick test, a full one is no real choice beside it. */
const MIN_FULL_CHOICE_QUESTIONS = 2 * FIRST_FOCUS_QUESTIONS;

export const MAX_SUBJECT_QUESTIONS = 4;

const MAX_FOCUS_SUBJECTS = 3;

/** One subject in three at most, and one of two: a focus on most subjects is no focus. */
const SUBJECTS_PER_FOCUS = 3;

const MIN_FOCUS_CHOICES = 2;

/** Small differences in answer evidence must not reverse a system-owned focus. */
const FOCUS_CHANGE_MARGIN = 0.1;

export const UNKNOWN_STREAK = 3;

/** `continuation` is the full test, under the name records saved before it could come first. */
export type SittingKind = "continuation" | "first";

export function getQuickTestQuestions(quickSubjects: number): number {
  return Math.min(FIRST_FOCUS_QUESTIONS, MAX_SUBJECT_QUESTIONS * quickSubjects);
}

/** At most half the exam's own paper, so it stays well short of a mock. */
export function getFullTestQuestions({
  paperQuestions,
  topics,
}: {
  /** Null when the exam doesn't say how many it asks. */
  paperQuestions: number | null;
  topics: number;
}): number {
  return Math.min(
    FULL_FOCUS_QUESTIONS,
    ANSWERS_PER_TOPIC * topics,
    paperQuestions ? Math.max(FIRST_FOCUS_QUESTIONS, Math.floor(paperQuestions / 2)) : Infinity,
  );
}

export function isFullTestChoice(questions: number): boolean {
  return questions >= MIN_FULL_CHOICE_QUESTIONS;
}

export function hasUnknownStreak(outcomes: readonly ("correct" | "dontKnow" | "wrong")[]): boolean {
  const streak = outcomes.length - 1 - outcomes.findLastIndex((outcome) => outcome !== "dontKnow");
  return streak >= UNKNOWN_STREAK;
}

export type FocusCandidate = {
  /** Mean belief over its topics, from real answers only: 0 to 1. */
  belief: number;
  key: string;
  /** Its planning share of the exam. */
  share: number;
};

/** Takes candidates in the notice's order and returns the most needed first. */
export function rankFocus(
  candidates: readonly FocusCandidate[],
  { incumbent = [] }: { incumbent?: readonly string[] } = {},
): { key: string }[] {
  if (candidates.length < MIN_FOCUS_CHOICES) {
    return [];
  }

  const count = Math.min(
    MAX_FOCUS_SUBJECTS,
    Math.max(1, Math.floor(candidates.length / SUBJECTS_PER_FOCUS)),
  );

  return candidates
    .map((candidate, index) => ({
      candidate,
      incumbent: incumbent.includes(candidate.key),
      index,
      need:
        candidate.share *
        (1 - candidate.belief) *
        (incumbent.includes(candidate.key) ? 1 + FOCUS_CHANGE_MARGIN : 1),
    }))
    .filter((entry) => entry.need > 0)
    .toSorted(
      (a, b) =>
        b.need - a.need ||
        Number(b.incumbent) - Number(a.incumbent) ||
        b.candidate.share - a.candidate.share ||
        a.index - b.index,
    )
    .slice(0, count)
    .map(({ candidate }) => ({ key: candidate.key }));
}
