import { type Task } from "@/lib/types";
import { TASK_WAITS } from "@zoonk/ai/task-waits";
import { generateExampleLines } from "@zoonk/ai/tasks/variants/example-lines";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { EXAMPLE_LINES_CRITERIA } from "./criteria";
import { PERSONA_TEST_CASES } from "./persona-cases";
import { PLACE_LIST_CASES } from "./place-list-cases";
import { type ExampleLinesInput, TEST_CASES } from "./test-cases";

type ExampleLinesOutput = Awaited<ReturnType<typeof generateExampleLines>>["data"];

export const exampleLinesTask: Task<ExampleLinesInput, ExampleLinesOutput> = {
  criteria: [...EXAMPLE_LINES_CRITERIA, PLAIN_LANGUAGE_CRITERION],
  description:
    "Tie a lesson's explanations to one learner's life, a sentence per screen from the facts they shared, each a different moment, or nothing where nothing fits",
  generate: (input) =>
    generateExampleLines({
      ...input,
      country: input.country ?? null,
      learnerHomeCountry: input.learnerHomeCountry ?? null,
      wait: TASK_WAITS["example-lines"],
    }),
  id: "example-lines",
  name: "Example lines",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "A learner reads an example line from their own life",
    reason: "One learner's line: the cheapest model that keeps the fit and the accuracy",
    waits: "A learner waits in the request",
  },
  testCases: [...TEST_CASES, ...PERSONA_TEST_CASES, ...PLACE_LIST_CASES],
};
