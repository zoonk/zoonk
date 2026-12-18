import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { challengePlanFixture } from "./_test-utils/challenge-plan";
import { draftEmptyScript } from "./assemble-challenge-case";
import { type BoundChallengePlan } from "./challenge-plan";
import { generateChallengeScript } from "./challenge-script";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./challenge-script.prompt.md", () => ({
  default: "Replies.{{#timeJumps}} Panels.{{/timeJumps}}",
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const params = {
  chapterTitle: "Reading a test",
  country: null,
  courseTitle: "Statistics",
  language: "en",
  level: "beginner",
  variant: "work",
} as const;

function withoutTimeJumps(plan: BoundChallengePlan): BoundChallengePlan {
  return {
    ...plan,
    decisions: plan.decisions.map((decision) => ({
      ...decision,
      choices: decision.choices.map((choice) => ({ ...choice, timePasses: null })),
    })),
  };
}

async function writeScript(
  plan: BoundChallengePlan,
  variant: (typeof params)["variant"] | "whatIf" = params.variant,
) {
  const { systemPrompt } = await generateChallengeScript({ ...params, plan, variant });
  const [options] = vi.mocked(generateText).mock.calls[0] ?? [];
  const format = await options?.output?.responseFormat;
  const schema = JSON.stringify(format?.type === "json" ? format.schema : null);

  return { schema, systemPrompt };
}

describe(generateChallengeScript, () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult(draftEmptyScript(challengePlanFixture())),
    );
  });

  it("asks for a time jump's panel only when the plan lets time pass", async () => {
    const withPanel = await writeScript(challengePlanFixture());

    expect(withPanel.systemPrompt).toContain("Replies. Panels.");
    expect(withPanel.schema).toContain('"panel"');

    vi.mocked(generateText).mockClear();
    const withoutPanel = await writeScript(withoutTimeJumps(challengePlanFixture()));

    expect(withoutPanel.systemPrompt).toContain("Replies.\n");
    expect(withoutPanel.schema).not.toContain('"panel"');
  });

  it("answers a what-if guess with its panel and no replies", async () => {
    const { schema } = await writeScript(challengePlanFixture(), "whatIf");

    expect(schema).toContain('"panel"');
    expect(schema).not.toContain('"replies"');
  });
});
