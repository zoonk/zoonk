import { SEED_LEARNERS_TODAY, getSeedLearner } from "@/datasets/seed-learners";
import { type TestCase } from "@/lib/types";
import { type PlanEditInput } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { type ExpectedChange, type PlanEditExpected } from "./scorer";

function personaCase({
  alternatives,
  changes,
  id,
  leftOut,
  learnerKey,
  request,
}: {
  alternatives?: ExpectedChange[][];
  changes: ExpectedChange[];
  id: string;
  leftOut?: boolean;
  learnerKey: string;
  request: string;
}): TestCase<PlanEditExpected, PlanEditInput> {
  const { goal, language } = getSeedLearner(learnerKey);

  return {
    expected: { alternatives, changes, leftOut },
    id: `${language}-persona-${learnerKey}-${id}`,
    userInput: {
      areas: goal.areas,
      goalKind: goal.kind,
      language,
      request,
      targetDate: goal.targetDate,
      today: SEED_LEARNERS_TODAY,
    },
  };
}

export const PERSONA_TEST_CASES: TestCase<PlanEditExpected, PlanEditInput>[] = [
  personaCase({
    alternatives: [[{ areas: ["The math physics uses"], kind: "focusAreas" }]],
    changes: [
      { areas: ["The math physics uses", "Calculus and linear algebra"], kind: "focusAreas" },
    ],
    id: "focus-math",
    learnerKey: "maya",
    request: "I want to get the math solid before anything else",
  }),
  personaCase({
    changes: [{ areas: ["Ciências da Natureza"], kind: "focusAreas" }],
    id: "foco-natureza",
    learnerKey: "ana",
    request: "quero dar mais atenção pra Ciências da Natureza, é onde eu vou pior",
  }),
  personaCase({
    changes: [{ bias: "moreExplanation", kind: "setPracticeBias" }],
    id: "mais-explicacao",
    learnerKey: "lucas",
    request: "quero mais explicação e menos exercício",
  }),
  personaCase({
    changes: [{ areas: ["Investir no longo prazo"], kind: "skipAreas" }],
    id: "pular-longo-prazo",
    learnerKey: "pedro",
    request: "pode tirar a parte de investir no longo prazo, não me interessa agora",
  }),
];
