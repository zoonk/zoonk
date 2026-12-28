import "server-only";
import { formatLocalContext } from "../_utils/language-context";
import {
  type LessonBrief,
  fillLessonPrompt,
  formatBrief,
} from "../drawn-lesson/drawn-lesson-prompt";
import { LESSON_PARTS } from "../drawn-lesson/lesson-parts";
import pictures from "../drawn-lesson/pictures.prompt.md";
import { type DrawnCallContext } from "../drawn-lesson/run-drawn-call";
import {
  type LessonWriting,
  NOW,
  type ParsedLesson,
  parseLesson,
  repairWords,
  writeWords,
} from "../drawn-lesson/write-words";
import { formatUsedSituations } from "../items/used-situations";
import shape from "./examples/tool-lesson-shape.prompt.md";
import { type ToolLesson, toolLessonSchema } from "./tool-lesson-schema";
import promptTemplate from "./write-tool-lesson.prompt.md";

/** The tool a lesson is practiced on, as its writer reads it. */
export type LessonTool = {
  description: string;
  /** Every try plays by itself before it asks. */
  heard: boolean;
  id: string;
  /** A try's answer can be a number they reach on it. */
  number: boolean;
  /** The JSON schema of its `fields`. */
  schema: string;
  /** It does something by itself, so the examples are watched on it. */
  shows: boolean;
};

export type WriteToolLessonParams = DrawnCallContext & {
  brief: LessonBrief;
  /** Null when no tool has them do it: pictures and questions teach it. */
  tool: LessonTool | null;
  usedSituations?: readonly string[];
};

/** The tools the prompt has something to say about beside what they say of themselves. */
const NOTED_TOOLS = [
  "codeRunner",
  "keyboardFretboard",
  "notationPlayer",
  "rhythmTapper",
  "shortWriting",
  "sketch",
  "speak",
  "sqlPlayground",
] as const;

const CODE_TOOLS: ReadonlySet<string> = new Set(["codeRunner", "codeTracer", "sqlPlayground"]);
const WORD_TOOLS: ReadonlySet<string> = new Set(["shortWriting", "speak"]);

function toVariants(tool: LessonTool | null): Record<string, boolean> {
  const id = tool?.id ?? "";

  return {
    ...Object.fromEntries(NOTED_TOOLS.map((name) => [name, name === id])),
    code: CODE_TOOLS.has(id),
    heard: Boolean(tool?.heard),
    number: Boolean(tool?.number),
    shows: Boolean(tool?.shows),
    tool: tool !== null,
    words: WORD_TOOLS.has(id),
  };
}

function formatTool({ description, schema }: LessonTool): string {
  return `# TOOL

${description}

Its \`fields\`, as a JSON schema:

${schema}

`;
}

function toWriting({
  brief,
  tool,
  usedSituations,
  ...context
}: WriteToolLessonParams): LessonWriting {
  const place = { country: brief.country, language: brief.language };
  const { does } = brief.practice;

  return {
    ...context,
    asked: `# THE_LESSON

${formatBrief(brief)}
THEY_DO: ${does}
${formatLocalContext({ ...place, shared: brief.ownPictures })}${formatUsedSituations({ indent: "", situations: usedSituations })}

${tool ? formatTool(tool) : ""}${NOW}`,
    systemPrompt: fillLessonPrompt({
      brief,
      parts: { ...LESSON_PARTS, PICTURES: pictures, SHAPE: shape },
      template: promptTemplate,
      variants: toVariants(tool),
    }),
    task: "write-tool-lesson",
  };
}

/** Where an answer isn't a whole lesson yet, in words a repair can follow. */
export function parseToolLesson(value: unknown): ParsedLesson<ToolLesson> {
  return parseLesson(toolLessonSchema, value);
}

/** A whole lesson on a tool, as the answer's JSON: the caller checks it and has it repaired. */
export function writeToolLesson(params: WriteToolLessonParams) {
  return writeWords(toWriting(params));
}

/** Returns what changes, never the whole lesson again. */
export function repairToolLesson({
  problems,
  written,
  ...params
}: WriteToolLessonParams & { problems: readonly string[]; written: unknown }) {
  return repairWords({ ...toWriting(params), problems, written });
}
