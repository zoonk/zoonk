import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { describe, expect, it } from "vitest";
import { temperatureSpec, writtenTemperatureLesson } from "./_test-utils/written-lessons";
import { checkWrittenLesson } from "./lesson-code-checks";

type Explanation = Extract<WrittenScreen, { kind: "explanation" }>;

const CREDIT = "Source: IBGE, Censo 2022";

const plot = {
  kind: "plot" as const,
  references: [],
  series: [{ mark: "points" as const, name: "Rate", points: [{ label: null, x: 2022, y: 47 }] }],
  title: "IBGE — annual survey",
  xLabel: "Year",
  xUnit: null,
  yLabel: "Rate",
  yUnit: "%",
};

function checkCredit(attrs: Partial<Explanation>) {
  const lesson = writtenTemperatureLesson();

  const screen: Explanation = {
    everydayExample: null,
    explore: null,
    image: null,
    kind: "explanation",
    text: "Some regions have higher rates than others.",
    title: "Literacy",
    visual: null,
    ...attrs,
  };

  const checked = checkWrittenLesson({
    language: "en",
    lesson: { ...lesson, screens: lesson.screens.toSpliced(4, 1, screen) },
    level: "beginner",
    spec: temperatureSpec(),
  });

  return checked.problems.filter(({ code }) => code === "visualData");
}

describe(checkWrittenLesson, () => {
  it.each([
    ["a picture's alt text", { image: { alt: CREDIT, prompt: "Draw a map" } }],
    ["a picture's description", { image: { alt: "A map", prompt: `Draw a map.\n${CREDIT}` } }],
    [
      "a Markdown table",
      { text: `| Region | Rate |\n| --- | --- |\n| North | 47% |\n\n**${CREDIT}**` },
    ],
    ["a plot title", { visual: plot }],
  ] satisfies [string, Partial<Explanation>][])(
    "refuses an unbound credit in %s",
    (_place, attrs) => {
      expect(checkCredit(attrs)).toStrictEqual([
        expect.objectContaining({ problem: expect.stringContaining("credit"), screen: 4 }),
      ]);
    },
  );

  it("allows prose that mentions a publisher", () => {
    expect(checkCredit({ text: "IBGE publishes census results every decade." })).toStrictEqual([]);
  });
});
