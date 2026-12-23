import { type StepKind } from "@zoonk/db/enums";
import { type JsonObject } from "@zoonk/utils/json";
import { readActivityBlocks } from "./activity-layout";
import { type Block } from "./layout";
import {
  type Fields,
  line,
  lineWhenThere,
  openAnswer,
  toChoices,
  toLine,
  toRows,
} from "./layout-parts";

const OPTIONAL_TITLE = { isOptional: true, role: "title" } as const;

const SCREEN_BLOCKS: Partial<Record<StepKind, Fields>> = {
  activity: readActivityBlocks,
  check: (content) => [
    line(content, ["context"], "context", { isOptional: true }),
    line(content, ["question"], "question"),
    toChoices({ content, path: ["options"] }),
  ],
  explanation: (content) => [
    line(content, ["title"], "title", OPTIONAL_TITLE),
    line(content, ["text"], "explain"),
    ...lineWhenThere(content, ["exampleLineSlot", "line"], "example"),
  ],
  hook: (content) =>
    content.variant === "guess"
      ? [
          line(content, ["question"], "question"),
          toChoices({ content, hasReasons: false, path: ["options"] }),
          line(content, ["reveal"], "reveal"),
        ]
      : [line(content, ["text"], "explain")],
  summary: (content) => [
    {
      kind: "rows",
      ...toRows({
        add: "takeaway",
        content,
        lines: (at) => [toLine(content, [...at, "text"], "takeaway")],
        make: { text: "" },
        min: 1,
        path: ["ideas"],
      }),
    },
  ],
  typedAnswer: (content) => [
    line(content, ["context"], "context", { isOptional: true }),
    line(content, ["question"], "question"),
    line(content, ["sampleAnswer"], "modelAnswer"),
    ...openAnswer(content),
  ],
  workedExample: (content) => [
    line(content, ["title"], "title", OPTIONAL_TITLE),
    line(content, ["problem"], "problem"),
    {
      kind: "rows",
      ...toRows({
        add: "step",
        content,
        isOrdered: true,
        lines: (at) => [toLine(content, [...at, "text"], "step")],
        make: { text: "" },
        min: 2,
        path: ["steps"],
      }),
    },
    line(content, ["result"], "result"),
  ],
};

/** Everything someone reads on a screen, in the order they meet it. */
export function readScreenBlocks({
  content,
  kind,
}: {
  content: JsonObject;
  kind: StepKind;
}): Block[] {
  return SCREEN_BLOCKS[kind]?.(content) ?? [];
}
