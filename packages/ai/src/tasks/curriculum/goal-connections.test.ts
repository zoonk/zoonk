import { generateText } from "ai";
import { describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { writeGoalConnections } from "./goal-connections";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./goal-connections.prompt.md", () => ({ default: "" }));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const SKILLS = [
  {
    description: "How arches differ",
    key: "s1",
    name: "Recognize foot arch types",
    neededBy: ["s3"],
    outcome: false,
  },
  {
    description: "How a foot rolls in",
    key: "s2",
    name: "Spot overpronation",
    neededBy: [],
    outcome: false,
  },
  {
    description: "Pick a shoe for a foot",
    key: "s3",
    name: "Choose a running shoe",
    neededBy: [],
    outcome: true,
  },
];

type JsonSchema = { properties?: Record<string, JsonSchema>; required?: string[] };
type WrittenOutput = { responseFormat: PromiseLike<{ schema?: JsonSchema }> };

async function writtenSchema(): Promise<JsonSchema | undefined> {
  const [call] = vi.mocked(generateText).mock.calls.map(([options]) => options);
  const format = await (call?.output as WrittenOutput | undefined)?.responseFormat;
  return format?.schema?.properties?.connections;
}

describe(writeGoalConnections, () => {
  it("asks for a sentence under every skill's key and keeps each as one plain line", async () => {
    vi.mocked(generateText).mockResolvedValueOnce(
      createGenerateTextResult({
        connections: {
          s1: "Telling **arches** apart — the first clue.",
          s2: "Narrows the choice.",
          s3: "Answers it.",
        },
      }) as never,
    );

    const { data } = await writeGoalConnections({
      goal: "Choosing running shoes for flat feet",
      language: "en",
      skills: SKILLS,
    });

    expect(data).toStrictEqual({
      s1: "Telling arches apart, the first clue.",
      s2: "Narrows the choice.",
      s3: "Answers it.",
    });

    const schema = await writtenSchema();

    expect(schema?.required).toStrictEqual(["s1", "s2", "s3"]);
    expect(JSON.stringify(schema?.properties)).not.toContain("null");
  });

  it("fails when a skill comes back blank, so the step runs again", async () => {
    vi.mocked(generateText).mockResolvedValueOnce(
      createGenerateTextResult({ connections: { s1: "One.", s2: "  ", s3: "Three." } }) as never,
    );

    await expect(
      writeGoalConnections({
        goal: "Choosing running shoes for flat feet",
        language: "en",
        skills: SKILLS,
      }),
    ).rejects.toThrow("s2");
  });
});
