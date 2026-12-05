import { describe, expect, it } from "vitest";
import { type BlueprintExtraction } from "./extract-exam-blueprint";
import { withSharedClockSitting } from "./shared-clock-sections";

type Section = NonNullable<BlueprintExtraction["mock"]>["sections"][number];

function section(name: string, kind: Section["kind"], minutes: number | null): Section {
  return {
    breakAfterMinutes: null,
    day: null,
    kind,
    minutes,
    name,
    navigation: null,
    passages: [],
    questions: kind === "objective" ? 20 : null,
    tasks: [],
    tools: null,
  };
}

function reading(sections: Section[], timeLimitMinutes: number | null): BlueprintExtraction {
  return {
    choiceGroups: [],
    dates: [],
    edition: { passages: [], questionCount: null, timeZone: null, year: null },
    formats: [
      {
        count: null,
        countPassage: null,
        description: "",
        document: 1,
        entry: null,
        kind: "essay",
        markingPassage: null,
        options: null,
        partialCredit: null,
        passage: "",
        sections: ["Part 2"],
        select: null,
      },
    ],
    mock: {
      adaptive: false,
      order: null,
      passages: [],
      scoring: {
        description: "",
        finalShares: [],
        marking: [],
        method: "raw",
        parts: [],
        relative: false,
        scale: null,
        totalMinimum: null,
        wrongPenalty: null,
      },
      sections,
      timeLimitMinutes,
      totalQuestions: 20,
    },
    reusePolicy: { document: null, passage: null, pastQuestions: "unknown" },
    rules: [],
    subjects: [],
    testedLanguage: null,
    topicFrequency: [],
  };
}

describe(withSharedClockSitting, () => {
  it("names a paper's two parts that each take the whole exam's time as one sitting", () => {
    const read = reading(
      [section("Part 1", "objective", 235), section("Part 2", "written", 235)],
      235,
    );

    const sitting = withSharedClockSitting(read);

    expect(sitting.mock?.sections.map((item) => item.name)).toStrictEqual([
      "Part 1 + Part 2",
      "Part 1 + Part 2",
    ]);

    expect(sitting.formats[0]?.sections).toStrictEqual(["Part 1 + Part 2"]);
  });

  it.each([
    {
      name: "parts timed apart",
      sections: [section("Part 1", "objective", 120), section("Part 2", "written", 115)],
    },
    {
      name: "a sitting already shared",
      sections: [section("Paper", "objective", 235), section("Paper", "written", 235)],
    },
    {
      name: "two objective parts",
      sections: [section("Part 1", "objective", 235), section("Part 2", "objective", 235)],
    },
  ])("leaves $name as read", ({ sections }) => {
    const read = reading(sections, 235);
    expect(withSharedClockSitting(read)).toBe(read);
  });
});
