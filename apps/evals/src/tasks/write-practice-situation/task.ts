import { type CodeCheckResult, type Task } from "@/lib/types";
import {
  type WritePracticeSituationParams,
  type WrittenPracticeSituation,
  writePracticeSituation,
} from "@zoonk/ai/tasks/practice/write-practice-situation";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { type ExpectedSituation, TEST_CASES } from "./test-cases";

const SECRETS = 3;

const ATTITUDE =
  /\b(?:confident|empathy|empathetic|active listening|professional|empatia|confiante|escuta ativa)\b/iu;

/** What's about the other person is told from outside, or it reads as if it were about whoever practices. */
const SPEAKS_AS_THEM = /\b(?:I|I'm|my|me|eu|meu|minha|quero|preciso)\b/iu;

function checkSituation({
  expected: { neverSays = [], says = [], stop = null },
  output,
}: {
  expected: ExpectedSituation;
  output: WrittenPracticeSituation;
}): CodeCheckResult {
  const { page } = output;
  const text = JSON.stringify(page);

  const checks: readonly (readonly [boolean, string])[] = [
    [output.stop !== stop, `stop should be ${stop}, got ${output.stop}`],
    ...(page
      ? ([
          [page.secrets.length !== SECRETS, "Not three different secrets"],
          [
            SPEAKS_AS_THEM.test(
              [page.wants, ...page.secrets.flatMap(({ hides, limit }) => [hides, limit])]
                .join("\n")
                .replaceAll(/[“"][^”"]*[”"]/gu, ""),
            ),
            "Tells the other person's side as “I”",
          ],
          [page.worse.length === 0, "Nothing makes it worse"],
          [ATTITUDE.test(page.goals.join("\n")), "A goal nobody could hear"],
          [
            page.secrets.some(({ hides }) => page.opening.includes(hides)),
            "The first line gives the secret away",
          ],
          ...says.map((word) => [!text.includes(word), `Leaves out ${word}`] as const),
          ...neverSays.map((word) => [text.includes(word), `Keeps ${word}`] as const),
        ] as const)
      : []),
  ];

  const problems = checks.filter(([found]) => found).map(([, problem]) => problem);
  return { passed: checks.length - problems.length, problems, total: checks.length };
}

export const writePracticeSituationTask: Task<
  WritePracticeSituationParams,
  WrittenPracticeSituation,
  ExpectedSituation
> = {
  codeChecks: ({ output, testCase }) =>
    checkSituation({
      expected: testCase.expected ?? {},
      output: JSON.parse(output) as WrittenPracticeSituation,
    }),
  criteria: [
    {
      expectations:
        "With only the story and the offer, somebody good can get a yes from each of the three secrets, and has to find out something to do it. Notice an offer that points at the answer, a limit nothing offered can meet, and three secrets that ask for the same thing.",
      id: "winnable",
      label: "Skill wins it",
    },
    {
      expectations:
        "The other person is somebody ordinary in the middle of an ordinary day, with a reason that makes sense. Notice a caricature, a guess at a real person's private life, or a rule or price nobody gave shown as the company's.",
      id: "person",
      label: "An ordinary person",
    },
    PLAIN_LANGUAGE_CRITERION,
  ],
  description: "Turn a plain description into a conversation to practice",
  generate: writePracticeSituation,
  id: "write-practice-situation",
  latencyBudget: { p50: 15, p95: 30 },
  name: "Practice situation",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Whoever writes a company's situations, or one person getting ready for tomorrow",
    reason:
      "One page is practiced by a whole team. A conversation that can't be won, or that anybody wins, teaches nothing.",
    waits: "Somebody waits about a minute for it, watching it being made",
  },
  testCases: TEST_CASES,
};
