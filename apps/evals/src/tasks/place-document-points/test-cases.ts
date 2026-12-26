import { AIRLINE_LESSONS, FOOD_LESSONS, FORKLIFT_LESSONS } from "@/datasets/policy-lessons";
import { AIRLINE_RULES, FOOD_RULES, FORKLIFT_RULES } from "@/datasets/policy-rules";
import { type TestCase } from "@/lib/types";
import { type PlaceDocumentPointsParams } from "@zoonk/ai/tasks/teams/place-document-points";
import { type PolicyVariant } from "./policy-variant";
import { VARIANTS } from "./variants";

export type PlacedExpected = {
  /** The rules nobody would learn from the course, by their position. */
  missing: number[];
  rules: readonly string[];
};

const COURSES = {
  airline: { language: "en", lessons: AIRLINE_LESSONS, rules: AIRLINE_RULES },
  food: { language: "pt", lessons: FOOD_LESSONS, rules: FOOD_RULES },
  forklift: { language: "en", lessons: FORKLIFT_LESSONS, rules: FORKLIFT_RULES },
} as const;

function toOneLine(text: string): string {
  return text.replaceAll(/\s+/gu, " ");
}

function findRule({ key, rules }: { key: string; rules: readonly string[] }): number {
  const rule = rules.findIndex((words) => toOneLine(words).includes(key));

  if (rule === -1) {
    throw new Error(`No rule says "${key}"`);
  }

  return rule;
}

function toCase({
  course,
  id,
  missing = [],
  moved = {},
  said = {},
}: PolicyVariant): TestCase<PlacedExpected, PlaceDocumentPointsParams> {
  const { language, lessons, rules } = COURSES[course];
  const all = lessons.flatMap(({ lines }) => lines);

  const linesOf = (keys: readonly string[]) =>
    keys.map((key) => {
      const line = all.find(({ teaches }) => teaches.includes(key));

      if (!line) {
        throw new Error(`No lesson teaches "${key}"`);
      }

      return { key, line };
    });

  const changed = new Map(linesOf(Object.keys(said)).map(({ key, line }) => [line, said[key]]));

  const placed = linesOf(Object.keys(moved)).map(({ key, line }) => ({ line, to: moved[key] }));

  return {
    expected: { missing: missing.map((key) => findRule({ key, rules })), rules },
    id,
    language,
    userInput: {
      language,
      lessons: lessons.map(({ lines, title }, index) => ({
        text: [
          ...lines.filter((line) => placed.every((move) => move.line !== line)),
          ...placed.filter(({ to }) => to === index).map(({ line }) => line),
        ]
          .flatMap((line) => (changed.has(line) ? (changed.get(line) ?? []) : line.says))
          .join("\n"),
        title,
      })),
      rules: [...rules],
    },
  };
}

export const TEST_CASES = VARIANTS.map((variant) => toCase(variant));
