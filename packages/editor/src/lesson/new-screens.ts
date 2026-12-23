import { type StepKind } from "@zoonk/db/enums";
import { type JsonObject } from "@zoonk/utils/json";

/** The kinds of screen someone can write by hand. */
export const NEW_SCREENS = [
  "explain",
  "example",
  "question",
  "guess",
  "order",
  "match",
  "sort",
  "recap",
] as const;

export type NewScreen = (typeof NEW_SCREENS)[number];

/** The first one starts as the right one, so what each line asks for makes sense at a glance. */
function newOption(isCorrect: boolean, hasReason = true): JsonObject {
  return { id: crypto.randomUUID(), isCorrect, text: "", ...(hasReason && { reason: "" }) };
}

function activity(template: string, fields: JsonObject): JsonObject {
  return { check: { explanation: "", kind: "interaction" }, fields, prompt: "", template };
}

function newSteps(count: number): JsonObject[] {
  return Array.from({ length: count }, () => ({ id: crypto.randomUUID(), text: "", why: "" }));
}

function newGroups(): JsonObject {
  const groups = Array.from({ length: 2 }, () => ({
    id: crypto.randomUUID(),
    label: "",
    rule: "",
  }));

  const items = [...groups, ...groups.slice(0, 1)].map((group) => ({
    groupId: group.id,
    id: crypto.randomUUID(),
    text: "",
    why: "",
  }));

  return { groups, items };
}

/** A screen as it opens: the right fields, all of them empty. */
export function startScreen(screen: NewScreen): { content: JsonObject; kind: StepKind } {
  switch (screen) {
    case "example":
      return {
        content: { problem: "", result: "", steps: [{ text: "" }, { text: "" }] },
        kind: "workedExample",
      };
    case "question":
      return {
        content: {
          basis: null,
          options: [newOption(true), newOption(false), newOption(false)],
          question: "",
        },
        kind: "check",
      };
    case "guess":
      return {
        content: {
          options: [newOption(true, false), newOption(false, false), newOption(false, false)],
          question: "",
          reveal: "",
          variant: "guess",
        },
        kind: "hook",
      };
    case "order":
      return { content: activity("processOrder", { steps: newSteps(3) }), kind: "activity" };
    case "match":
      return {
        content: activity("matchPairs", {
          pairs: newSteps(3).map(({ id = "" }) => ({ id, left: "", right: "" })),
        }),
        kind: "activity",
      };
    case "sort":
      return { content: activity("categorize", newGroups()), kind: "activity" };
    case "recap":
      return { content: {}, kind: "summary" };
    case "explain":
      return { content: { text: "" }, kind: "explanation" };
    default:
      return screen satisfies never;
  }
}

/** A question practice asks, as it opens. */
export function startQuestion(): JsonObject {
  return {
    options: [newOption(true), newOption(false), newOption(false)].map(
      ({ id: _id, ...option }) => option,
    ),
    question: "",
  };
}
