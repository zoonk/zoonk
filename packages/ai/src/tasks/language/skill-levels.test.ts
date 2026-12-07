import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { classifySkillLevels } from "./skill-levels";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));
vi.mock("./skill-levels.prompt.md", () => ({ default: "Place skills in {{TARGET_LANGUAGE}}." }));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const SKILLS = [
  { band: ["A1", "A2"], description: "Say why you came", id: "immigration", name: "Immigration" },
  { band: ["B1", "B2"], description: "Follow a meeting", id: "meeting", name: "Meetings" },
  { band: ["A1", "A2"], description: "Ask about the rent", id: "rent", name: "Rent" },
  { band: ["C1", "C2"], description: "Negotiate a lease", id: "lease", name: "Lease" },
] as const;

describe(classifySkillLevels, () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps each answer to its own skill's band and mode and leaves a skill skipped or answered both ways untagged", async () => {
    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({
        skills: [
          { id: "2", level: "upper", mode: "listen" },
          { id: "1", level: "lower", mode: "talk" },
          { id: "4", level: "lower", mode: "read" },
          { id: "4", level: "upper", mode: "read" },
          { id: "3", level: "upper", mode: "write" },
          { id: "3", level: "upper", mode: "talk" },
          { id: "9", level: "upper", mode: "talk" },
        ],
      }),
    );

    const { data, systemPrompt, userPrompt } = await classifySkillLevels({
      skills: SKILLS,
      targetLanguage: "en",
    });

    expect(data.levels).toStrictEqual([
      { id: "immigration", level: "A1" },
      { id: "meeting", level: "B2" },
      { id: "rent", level: "A2" },
    ]);

    expect(data.modes).toStrictEqual([
      { id: "immigration", mode: "spokenInteraction" },
      { id: "meeting", mode: "listening" },
      { id: "lease", mode: "reading" },
    ]);

    expect(systemPrompt).toBe("Place skills in US English.");
    expect(userPrompt).toContain("TARGET_LANGUAGE: US English");
    expect(userPrompt).toContain("2. B1 or B2 | Meetings: Follow a meeting");
  });

  it("falls back to Gemini 4 Neon at low reasoning while Luna reasons at medium", async () => {
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult({ skills: [] }));

    await classifySkillLevels({ skills: SKILLS, targetLanguage: "en" });

    expect(vi.mocked(generateText).mock.calls[0]?.[0]).toMatchObject({
      model: "openai/gpt-6-luna",
      providerOptions: {
        gateway: { models: ["google/gemini-4-neon"] },
        google: { thinkingConfig: { thinkingLevel: "low" } },
        openai: { reasoningEffort: "medium" },
      },
      reasoning: "medium",
    });
  });
});
