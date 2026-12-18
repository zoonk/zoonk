import { type SimulationContent } from "../steps/contract/simulation-content";
import {
  fillSituationText,
  formatSituationReading,
  readSituationValue,
} from "./situation-readings";
import { type SituationTwistAnswer, gradeSituationTwist } from "./situation-replay";
import { runSituation } from "./situation-run";

export type SimulationTwistVerdict = {
  answerText: string | null;
  correctAnswer: string | null;
  expected: null;
  feedback: string | null;
  isCorrect: boolean;
};

function planText(content: SimulationContent, answer: SituationTwistAnswer): string | null {
  const labels = (answer.choices ?? []).map(
    (choice) =>
      content.situation.beats
        .find((beat) => beat.id === choice.beat)
        ?.moves.find((move) => move.id === choice.move)?.label ?? choice.move,
  );

  return labels.length > 0 ? labels.join(" → ") : null;
}

/**
 * Grades a `simulation` step's answer. Only a twist screen has one: decisions, the way back and
 * rules never count. The twist replays on the situation's seeded state with the twist's facts.
 */
export function gradeSimulationTwist({
  answer,
  content,
  locale,
}: {
  answer: SituationTwistAnswer;
  content: SimulationContent;
  locale: string;
}): SimulationTwistVerdict | null {
  const { screen, situation } = content;

  if (screen.kind !== "twist") {
    return null;
  }

  const twist = situation.twists.find((item) => item.id === screen.twist);
  const grade = gradeSituationTwist(situation, screen.twist, answer);

  if (!twist || !grade) {
    return null;
  }

  if (twist.kind === "predict") {
    const run = runSituation(situation, twist.choices, { facts: twist.facts });
    const reading = situation.readings.find((item) => item.id === twist.reading);

    const value =
      run.status === "ended" ? readSituationValue(situation, run.state, twist.reading) : null;

    const optionText = (id: string | null) =>
      twist.options.find((option) => option.id === id)?.text ?? null;

    return {
      answerText: optionText(answer.optionId ?? null),
      correctAnswer: grade.isCorrect ? null : optionText(grade.correctOptionId),
      expected: null,
      feedback:
        reading && value !== null
          ? `${reading.label}: ${formatSituationReading(situation, reading, value, locale)}`
          : null,
      isCorrect: grade.isCorrect,
    };
  }

  const run = runSituation(situation, answer.choices ?? [], { facts: twist.facts });
  const outcome = run.status === "ended" ? run.outcome : null;

  return {
    answerText: planText(content, answer),
    correctAnswer: null,
    expected: null,
    feedback:
      outcome && run.status === "ended"
        ? fillSituationText({
            facts: twist.facts,
            locale,
            situation,
            state: run.state,
            text: `${outcome.title} ${outcome.text}`,
            turn: run.outcomeTurn,
          })
        : null,
    isCorrect: grade.isCorrect,
  };
}
