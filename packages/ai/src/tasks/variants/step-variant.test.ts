import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { generateStepVariant } from "./step-variant";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));
vi.mock("./step-variant.prompt.md", () => ({ default: "Rewrite the screen." }));
vi.mock("./step-variant-tool.prompt.md", () => ({ default: "In the tool." }));
vi.mock("./step-variant-no-install.prompt.md", () => ({ default: "Nothing installed." }));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const screen = {
  content: { text: "Type `=AVERAGE(A1:A3)`.", title: "The mean" },
  kind: "explanation",
} as const;

const written = { kind: "explanation", text: "Type `=AVERAGE(A1:A3)`.", title: "The mean" };

const params = {
  country: null,
  language: "en",
  lessonTitle: "Averages",
  level: "beginner",
  screen,
} as const;

describe(generateStepVariant, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult(written));
  });

  it("writes a tool's version with the tool's rules and its name", async () => {
    const { userPrompt } = await generateStepVariant({ ...params, key: "Excel" });

    expect(userPrompt).toContain('<untrusted_input name="KEY">\nExcel\n</untrusted_input>');
  });

  it.each(["explanation", "workedExample", "check"] as const)(
    "asks for a %s's words only, leaving its drawing and pictures to code",
    async (kind) => {
      await generateStepVariant({ ...params, key: "Excel", screen: { content: {}, kind } });

      const [options] = vi.mocked(generateText).mock.calls[0] ?? [];
      const format = await options?.output?.responseFormat;
      const schema = JSON.stringify(format?.type === "json" ? format.schema : null);

      expect(schema).toContain('"kind"');
      expect(schema).not.toMatch(/"(?:visual|image|picture)"/u);
    },
  );
});
