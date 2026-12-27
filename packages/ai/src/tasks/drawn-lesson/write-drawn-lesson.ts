import "server-only";
import { formatLocalContext } from "../_utils/language-context";
import { formatUsedSituations } from "../items/used-situations";
import { toBulletList } from "./answer-blocks";
import { type DrawingPlan } from "./drawing-plan";
import { type LessonBrief, fillLessonPrompt, formatBrief } from "./drawn-lesson-prompt";
import { type DrawnLesson, drawnLessonSchema } from "./drawn-lesson-schema";
import shape from "./examples/lesson-shape.prompt.md";
import { LESSON_PARTS } from "./lesson-parts";
import pictures from "./pictures.prompt.md";
import { type DrawnCallContext } from "./run-drawn-call";
import promptTemplate from "./write-drawn-lesson.prompt.md";
import {
  type LessonWriting,
  NOW,
  type ParsedLesson,
  parseLesson,
  repairWords,
  writeWords,
} from "./write-words";

export type WriteDrawnLessonParams = DrawnCallContext & {
  brief: LessonBrief;
  /** What's written on the drawing and every place it has, as text (core's `describeDrawing`). */
  drawing: string;
  plan: DrawingPlan;
  usedSituations?: readonly string[];
};

function formatPlan({ cases, facts, idea, names, tries }: DrawingPlan): string {
  const shown = cases.map(
    ({ ends, surprise, what, why }) =>
      `${surprise ? "The surprise, which comes last: " : ""}${what} → ${ends}. Why: ${why}`,
  );

  const asked = tries.map(
    ({ get, right }) =>
      `${get}. Right: ${typeof right === "string" ? right : JSON.stringify(right)}`,
  );

  return `The one idea: ${idea}

What the drawing rests on:
${toBulletList(facts, facts.length)}

Names worth leaving with: ${names.join("; ")}

What they see, each one a different result, in the order of the drawing's \`cases\`:
${toBulletList(shown, shown.length)}

Their turn, in the order of its \`tries\`:
${toBulletList(asked, asked.length) || "- Nothing to set: they press, and watch."}`;
}

function firstTurn({ brief, drawing, plan, usedSituations }: WriteDrawnLessonParams): string {
  const place = { country: brief.country, language: brief.language };

  return `# THE_LESSON

${formatBrief(brief)}
${formatLocalContext({ ...place, shared: brief.ownPictures })}${formatUsedSituations({ indent: "", situations: usedSituations })}

${formatPlan(plan)}

# THE_DRAWING

${drawing}

${NOW}`;
}

function toWriting(params: WriteDrawnLessonParams): LessonWriting {
  const { brief, drawing: _drawing, plan: _plan, usedSituations: _used, ...context } = params;

  return {
    ...context,
    asked: firstTurn(params),
    systemPrompt: fillLessonPrompt({
      brief,
      parts: { ...LESSON_PARTS, PICTURES: pictures, SHAPE: shape },
      template: promptTemplate,
    }),
    task: "write-drawn-lesson",
  };
}

/** Where an answer isn't a whole lesson yet, in words a repair can follow. */
export function parseDrawnLesson(value: unknown): ParsedLesson<DrawnLesson> {
  return parseLesson(drawnLessonSchema, value);
}

/** The whole lesson's words, as the answer's JSON: the caller checks it and has it repaired. */
export function writeDrawnLesson(params: WriteDrawnLessonParams) {
  return writeWords(toWriting(params));
}

/** Returns what changes, never the whole lesson again. */
export function repairDrawnLesson({
  problems,
  written,
  ...params
}: WriteDrawnLessonParams & { problems: readonly string[]; written: unknown }) {
  return repairWords({ ...toWriting(params), problems, written });
}
