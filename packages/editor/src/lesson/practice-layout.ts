import {
  MAX_CHOICE_OPTIONS,
  MAX_PRACTICE_OPTIONS,
} from "@zoonk/core/library/steps/contract/choice-limits";
import { type JsonObject } from "@zoonk/utils/json";
import { writeAt } from "./content-paths";
import { type QuestionView } from "./draft-views";
import { type Block, type Row } from "./layout";
import { line, openAnswer, toChoices, toLine, toRows, toTexts } from "./layout-parts";

/** A practice question keeps the field when there's no context to read first. */
const NO_CONTEXT = { isOptional: true, whenEmpty: null } as const;

function trueOrFalse(content: JsonObject): Block {
  const row = (isTrue: boolean): Row => ({
    id: String(isTrue),
    lines: [],
    mark: { isOn: content.isTrue === isTrue, of: "right", toggle: writeAt(["isTrue"], isTrue) },
    remove: null,
  });

  return {
    add: null,
    isNumbered: false,
    key: "isTrue",
    kind: "rows",
    marks: "one",
    rows: [row(true), row(false)],
  };
}

/** One someone adds is asked like a question on a screen, so it has as many answers. */
type PracticeFields = (content: JsonObject, isNew: boolean) => Block[];

const PRACTICE_BLOCKS: Partial<Record<string, PracticeFields>> = {
  essay: (content) => [
    line(content, ["context"], "context", NO_CONTEXT),
    line(content, ["question"], "question"),
    line(content, ["sampleOutline"], "modelAnswer"),
    toTexts({ add: "keyPoint", content, hint: "keyPoint", min: 1, path: ["keyPoints"] }),
    {
      kind: "rows",
      ...toRows({
        add: "keyPoint",
        content,
        lines: (at) => [
          toLine(content, [...at, "criterion"], "criterion"),
          toLine(content, [...at, "description"], "keyPoint", { role: "note" }),
        ],
        make: { criterion: "", description: "", points: null },
        min: 1,
        path: ["rubric"],
      }),
    },
  ],
  matchPairs: (content) => [
    line(content, ["question"], "question"),
    {
      kind: "rows",
      ...toRows({
        add: "pair",
        content,
        lines: (at) => [
          toLine(content, [...at, "left"], "card"),
          toLine(content, [...at, "right"], "answer"),
        ],
        make: { left: "", right: "" },
        min: 2,
        path: ["pairs"],
      }),
    },
    line(content, ["reason"], "reveal"),
  ],
  multipleChoice: (content, isNew) => [
    line(content, ["context"], "context", NO_CONTEXT),
    line(content, ["question"], "question"),
    toChoices({
      content,
      max: isNew ? MAX_CHOICE_OPTIONS : MAX_PRACTICE_OPTIONS,
      path: ["options"],
    }),
  ],
  numeric: (content) => [
    line(content, ["context"], "context", NO_CONTEXT),
    line(content, ["question"], "question"),
  ],
  order: (content) => [
    line(content, ["question"], "question"),
    toTexts({ add: "step", content, hint: "step", isOrdered: true, min: 2, path: ["steps"] }),
    line(content, ["reason"], "reveal"),
  ],
  trueFalse: (content) => [
    line(content, ["context"], "context", NO_CONTEXT),
    line(content, ["statement"], "statement"),
    trueOrFalse(content),
    line(content, ["reason"], "reveal"),
  ],
  typed: (content) => [
    line(content, ["context"], "context", NO_CONTEXT),
    line(content, ["question"], "question"),
    line(content, ["sampleAnswer"], "modelAnswer"),
    ...openAnswer(content),
  ],
};

export function readPracticeBlocks({
  content,
  format,
  live,
}: Pick<QuestionView, "content" | "format" | "live">): Block[] {
  const read = PRACTICE_BLOCKS[format === "spoken" ? "typed" : format];
  return read?.(content, live === null) ?? [];
}
