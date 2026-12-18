import {
  type ChapterCase,
  type ChapterCaseBeat,
  type ChapterCaseMeter,
  type ChapterCaseMove,
  type ChapterCaseNote,
  type ChapterCaseOutcome,
  type ChapterCaseSkill,
} from "../steps/contract/chapter-case-content";
import { type SituationChoice } from "../steps/contract/simulation-content";
import { caseSituation } from "./chapter-case-situation";
import { runSituation } from "./situation-run";

const QUALITY_SCORES: Record<ChapterCaseMove["quality"], number> = {
  fair: 0.5,
  strong: 1,
  weak: 0,
};

const PASS_SCORE = 0.5;

export type CaseStep = { beat: ChapterCaseBeat; move: ChapterCaseMove };

export type CaseMeterState = ChapterCaseMeter & { change: number; value: number };

type CaseProgress =
  | { beat: ChapterCaseBeat; status: "deciding"; steps: CaseStep[] }
  | {
      outcome: ChapterCaseOutcome;
      status: "ended";
      steps: CaseStep[];
      values: Record<string, number>;
    }
  | { status: "invalid" };

type CaseDebrief = {
  good: ChapterCaseNote[];
  improve: ChapterCaseNote[];
  practice: ChapterCaseSkill | null;
  skills: ChapterCaseSkill[];
};

function stepsOf(value: ChapterCase, choices: readonly SituationChoice[]): CaseStep[] {
  return choices.flatMap((choice) => {
    const beat = value.beats.find((item) => item.id === choice.beat);
    const move = beat?.moves.find((item) => item.id === choice.move);
    return beat && move ? [{ beat, move }] : [];
  });
}

/** Where the learner's moves leave the case: the next beat, or its outcome. */
export function getCaseProgress(
  value: ChapterCase,
  choices: readonly SituationChoice[],
): CaseProgress {
  const result = runSituation(caseSituation(value), choices);
  const steps = stepsOf(value, choices);

  switch (result.status) {
    case "awaiting": {
      const beat = value.beats.find((item) => item.id === result.beat.id);
      return beat ? { beat, status: "deciding", steps } : { status: "invalid" };
    }
    case "ended": {
      const outcome = value.outcomes.find((item) => item.id === result.outcome.id);

      return outcome
        ? { outcome, status: "ended", steps, values: result.state.values }
        : { status: "invalid" };
    }
    case "invalid":
      return { status: "invalid" };
    default:
      return result satisfies never;
  }
}

function scoreSteps(steps: readonly CaseStep[]): number {
  if (steps.length === 0) {
    return 0;
  }

  const total = steps.reduce((sum, step) => sum + QUALITY_SCORES[step.move.quality], 0);
  return total / steps.length;
}

/** A finished path scores the mean of its moves' quality; null until the case ends. */
export function gradeCasePath(value: ChapterCase, choices: readonly SituationChoice[]) {
  const progress = getCaseProgress(value, choices);

  if (progress.status !== "ended") {
    return null;
  }

  const score = scoreSteps(progress.steps);

  return {
    isCorrect: score >= PASS_SCORE,
    outcome: progress.outcome,
    score,
    steps: progress.steps,
  };
}

function valuesAfter(value: ChapterCase, choices: readonly SituationChoice[]) {
  const result = runSituation(caseSituation(value), choices);
  return result.status === "invalid" ? {} : result.state.values;
}

/** Each meter after the learner's moves, with how much the last move changed it. */
export function getCaseMeters(
  value: ChapterCase,
  choices: readonly SituationChoice[],
): CaseMeterState[] {
  const now = valuesAfter(value, choices);
  const before = valuesAfter(value, choices.slice(0, -1));

  return value.meters.map((meter) => {
    const current = now[meter.id] ?? meter.start;
    return { ...meter, change: current - (before[meter.id] ?? meter.start), value: current };
  });
}

function countImprovements(notes: readonly ChapterCaseNote[], skillId: string): number {
  return notes.filter((note) => note.skill === skillId).length;
}

/** The skill the learner's moves most need to practice, with every note they earned. */
export function getCaseDebrief(value: ChapterCase, steps: readonly CaseStep[]): CaseDebrief {
  const notes = steps.flatMap((step) => step.move.notes);
  const improve = notes.filter((note) => note.kind === "improve");

  const practice = value.skills.reduce<ChapterCaseSkill | null>((weakest, skill) => {
    const count = countImprovements(improve, skill.id);
    const best = weakest ? countImprovements(improve, weakest.id) : 0;
    return count > best ? skill : weakest;
  }, null);

  return {
    good: notes.filter((note) => note.kind === "good"),
    improve,
    practice,
    skills: value.skills,
  };
}
