import { type SolvableItem } from "@zoonk/ai/tasks/items/solve-items";

type Choice = Extract<SolvableItem, { format: "multipleChoice" }>;
type Statement = Extract<SolvableItem, { format: "trueFalse" }>;

export function choice({
  context = null,
  difficulty = "medium",
  fixedOrder = false,
  options,
  question,
}: Partial<Pick<Choice, "context" | "difficulty" | "fixedOrder">> &
  Pick<Choice, "options" | "question">): Choice {
  return {
    context,
    difficulty,
    fixedOrder,
    format: "multipleChoice",
    image: null,
    options,
    question,
    visual: null,
  };
}

export function statement({
  difficulty = "medium",
  isTrue,
  misconception = null,
  reason,
  statement: text,
}: Partial<Pick<Statement, "difficulty" | "misconception">> &
  Pick<Statement, "isTrue" | "reason" | "statement">): Statement {
  return {
    context: null,
    difficulty,
    format: "trueFalse",
    image: null,
    isTrue,
    misconception,
    reason,
    statement: text,
    visual: null,
  };
}
