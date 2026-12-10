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
  default: "Replies.{{#meters}} Effects.{{/meters}}{{#timeJumps}} Panels.{{/timeJumps}}",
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

async function writeScript(plan: BoundChallengePlan) {
  const { systemPrompt } = await generateChallengeScript({ ...params, plan });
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

  it("asks for meter effects and a time jump's panel when the plan has both", async () => {
    const { schema, systemPrompt } = await writeScript(challengePlanFixture());

    expect(systemPrompt).toContain("Replies. Effects. Panels.");
    expect(schema).toContain('"effects"');
    expect(schema).toContain('"panel"');
  });

  it("asks for neither when the plan has no meter and lets no time pass", async () => {
    const { schema, systemPrompt } = await writeScript({
      ...withoutTimeJumps(challengePlanFixture()),
      meters: [],
    });

    expect(systemPrompt).toContain("Replies.\n");
    expect(schema).not.toContain('"effects"');
    expect(schema).not.toContain('"panel"');
  });
});
