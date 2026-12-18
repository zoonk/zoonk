import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type OptionalCountry, type Task } from "@/lib/types";
import { sumLanguageModelUsage } from "@zoonk/ai/provenance/combine-task-provenance";
import { assembleChallengeCase } from "@zoonk/ai/tasks/challenge/assemble-challenge-case";
import { generateChallengePlan } from "@zoonk/ai/tasks/challenge/challenge-plan";
import {
  type ChallengeCaseParams,
  type WrittenChallengeCase,
} from "@zoonk/ai/tasks/challenge/challenge-schema";
import { generateChallengeScript } from "@zoonk/ai/tasks/challenge/challenge-script";
import { checkWrittenChallenge } from "@zoonk/core/library/challenges/challenge-case-content";
import {
  checkChallengePlan,
  drawChallengePlan,
} from "@zoonk/core/library/challenges/challenge-plan-check";
import { readLegacyChallenge } from "@zoonk/core/library/steps/contract/challenge-content";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { challengeAnswerKeys } from "./answer-keys";
import { CHALLENGE_CASE_CRITERIA } from "./criteria";
import { TEST_CASES } from "./test-cases";

async function generateFirstChallengeDraft(params: ChallengeCaseParams) {
  const plan = await generateChallengePlan(params);
  const tables = params.data ?? [];
  const drawn = drawChallengePlan({ plan: plan.data, tables });

  const problems = [
    ...drawn.problems,
    ...checkChallengePlan({
      language: params.language,
      plan: drawn.plan,
      skills: params.skills,
      tables,
      variant: params.variant,
    }),
  ];

  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }

  const script = await generateChallengeScript({ ...params, plan: drawn.plan });
  const { written, missing } = assembleChallengeCase({ plan: drawn.plan, script: script.data });

  if (missing.length > 0) {
    throw new Error(`The script left out ${missing.join(", ")}`);
  }

  return {
    data: written,
    initialPrompt: { systemPrompt: plan.systemPrompt, userPrompt: plan.userPrompt },
    systemPrompt: `${plan.systemPrompt}\n\n${script.systemPrompt}`,
    usage: sumLanguageModelUsage([plan.usage, script.usage]),
    userPrompt: `${plan.userPrompt}\n---\n${script.userPrompt}`,
  };
}

function checkOutput({ input, output }: { input: Record<string, unknown>; output: string }) {
  const { data = [], language, variant } = input as ChallengeCaseParams;
  const written = readLegacyChallenge(JSON.parse(output)) as WrittenChallengeCase;
  const { content, problems } = checkWrittenChallenge({ language, tables: data, variant, written });
  const delivered = content && { ...content, summary: written.summary };

  return {
    blockingProblems: problems,
    criteria: ["decisions"],
    ...(delivered ? challengeAnswerKeys(delivered) : {}),
    judgedOutput: delivered ? JSON.stringify(delivered, null, 2) : output,
    passed: problems.length === 0 ? 1 : 0,
    problems,
    total: 1,
  };
}

export const challengeCaseTask: Task<OptionalCountry<ChallengeCaseParams>, WrittenChallengeCase> = {
  codeChecks: ({ output, testCase }) => checkOutput({ input: testCase.userInput, output }),
  criteria: [...CHALLENGE_CASE_CRITERIA, PLAIN_LANGUAGE_CRITERION],
  description:
    "Write the challenge that closes a chapter: a work case where the learner applies the chapter's skill, or two everyday predictions for overview courses. Code checks the decision graph and the predictions, then a judge",
  generate: (input) => generateFirstChallengeDraft({ ...input, country: input.country ?? null }),
  id: "challenge-case",
  name: "Challenge case",
  priorities: {
    comparison: {
      criteria: {
        accuracy: "counts",
        decisions: "counts",
        depth: "counts",
        notes: "counts",
        plainLanguage: "counts",
        realism: "counts",
        screens: "counts",
      },
      preference: "canBlock",
      trade: COMPARISON_TRADES.core,
      weights: { accuracy: 3 },
    },
    distribution: "shared",
    first: "quality",
    reads: "A learner plays the case one screen at a time and reads each pick's note",
    reason: "Shared cases are reused across learners, and the case is the lesson's practice",
    waits: "Set by the lesson's wait: a learner, soon or later",
  },
  readerOutput: (params) => checkOutput(params).judgedOutput,
  requiresAnswerKeyCheck: true,
  score: ({ criteria, output, testCase }) =>
    scoreWithCodeChecks({
      check: (value) => checkOutput({ input: testCase.userInput, output: value }),
      criteria,
      output,
      testCase,
    }),
  testCases: TEST_CASES.map((testCase) => ({
    ...testCase,
    expectations: `${testCase.expectations}
Judge choice positions in the order shown here, after the app's shuffle. At decision time the learner sees the panel the step before revealed, the decision's messages and the choice texts, never their ids, ratings, replies or notes. Check those separately for accuracy and consequences.`,
  })),
};
