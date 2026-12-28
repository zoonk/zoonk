import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { generateCourseDetails } from "./course-details";
import type * as Ai from "ai";

vi.mock("./course-details.prompt.md", () => ({
  default:
    "Categories: {{CATEGORIES}}\nWrite in {{LEARNER_LANGUAGE}}.{{#languageCourse}} Teach {{TARGET_LANGUAGE}}.{{/languageCourse}}",
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const chapters = [
  { description: "How antibodies find germs", level: "overview", title: "Antibodies" },
];

describe(generateCourseDetails, () => {
  beforeEach(() => {
    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({
        audience: [" Parents deciding on vaccines. ", "parents deciding on vaccines", ""],
        categories: ["health", "science", "health", "society"],
        description: " Immunology is how the body tells friend from foe. ",
        foreignLanguage: null,
        outcomes: [
          "Read a vaccine leaflet.",
          "",
          "Tell a cold from the flu",
          "Explain how a vaccine trains memory cells",
          "Spot a misleading vaccine headline",
          "Explain why outbreaks stop",
        ],
        searchDescription: " Follow vaccine news. ",
        searchTitle: " Immunology Course Online. ",
        valueProposition: " Make sense of vaccine news. ",
      }),
    );
  });

  it("keeps the page's lists to their size, as phrases free of repeats, with at most two categories", async () => {
    const { data } = await generateCourseDetails({
      chapters,
      country: null,
      courseTitle: "Immunology",
      language: "en",
    });

    expect(data).toStrictEqual({
      categories: ["health", "science"],
      description: "Immunology is how the body tells friend from foe.",
      foreignLanguage: null,
      landingPage: {
        audience: ["Parents deciding on vaccines"],
        outcomes: [
          "Read a vaccine leaflet",
          "Tell a cold from the flu",
          "Explain how a vaccine trains memory cells",
          "Spot a misleading vaccine headline",
        ],
        search: { description: "Follow vaccine news.", title: "Immunology Course Online" },
        valueProposition: "Make sense of vaccine news.",
      },
    });
  });

  it.each([
    { code: "en-US", expected: "en", language: "pt" },
    { code: "pt-BR", expected: null, language: "pt" },
    { code: "ase", expected: null, language: "en" },
  ])("reads $code as $expected in a course written in $language", async ({ code, ...rest }) => {
    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({
        audience: [],
        categories: ["languages", "communication"],
        description: "",
        foreignLanguage: code,
        outcomes: [],
        searchDescription: "",
        searchTitle: "",
        valueProposition: "",
      }),
    );

    const { data } = await generateCourseDetails({
      chapters,
      country: null,
      courseTitle: "Language",
      language: rest.language,
    });

    expect(data).toMatchObject({ categories: ["languages"], foreignLanguage: rest.expected });
  });
});
