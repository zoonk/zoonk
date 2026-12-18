import { parseExpression } from "../activities/expression/parse-expression";
import {
  type Situation,
  type SituationMove,
  type SituationOperation,
} from "../steps/contract/simulation-content";

type TwistWordIssue = { code: "moveLabelNumber" | "outcomeNumber"; message: string };

/** Code fills an outcome's numbers from the run, so its words hold on a twist's facts too. */
function outcomeNumberIssues(situation: Situation): TwistWordIssue[] {
  return situation.outcomes.flatMap((outcome): TwistWordIssue[] =>
    /\d/u.test(`${outcome.title} ${outcome.text}`)
      ? [
          {
            code: "outcomeNumber",
            message: `Outcome "${outcome.id}" writes a number: write each value as {name} (a quantity or fact id) and the turn as {turn}, so code fills it from the run`,
          },
        ]
      : [],
  );
}

function amounts(operation: SituationOperation): string[] {
  switch (operation.op) {
    case "set":
      return [operation.value];
    case "add":
    case "transfer":
      return [operation.amount];
    case "schedule":
      return [operation.amount, operation.count];
    case "reveal":
    case "goto":
    case "end":
      return [];
    default:
      return operation satisfies never;
  }
}

function reads(move: SituationMove): Set<string> {
  return new Set(
    move.ops.flatMap(amounts).flatMap((source) => {
      const parsed = parseExpression(source);
      return parsed.ok ? parsed.expression.variables : [];
    }),
  );
}

/**
 * A plan twist shows the case's moves on its own facts, so a move whose amount comes from a fact
 * the twist changes can't write that amount in its label: it would show the case's number.
 */
function moveLabelIssues(situation: Situation): TwistWordIssue[] {
  const changed = new Set(
    situation.twists.flatMap((twist) =>
      twist.kind === "plan"
        ? Object.entries(twist.facts)
            .filter(([id, value]) => {
              const fact = situation.facts.find((item) => item.id === id);
              return JSON.stringify(fact?.value) !== JSON.stringify(value);
            })
            .map(([id]) => id)
        : [],
    ),
  );

  return situation.beats.flatMap((beat) =>
    beat.moves.flatMap((move): TwistWordIssue[] => {
      const fact = [...reads(move)].find((name) => changed.has(name));

      return fact && /\d/u.test(move.label)
        ? [
            {
              code: "moveLabelNumber",
              message: `Move "${move.id}" writes a number in its label, but a plan twist changes "${fact}", which sets its amount: name the move by what it is and let the facts and the drawing show the amount`,
            },
          ]
        : [];
    }),
  );
}

/** Words a twist shows on its own facts: an outcome's and a plan twist's move labels. */
export function twistWordIssues(situation: Situation): TwistWordIssue[] {
  return [...outcomeNumberIssues(situation), ...moveLabelIssues(situation)];
}
