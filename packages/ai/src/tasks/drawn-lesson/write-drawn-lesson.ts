import "server-only";
import { formatLocalContext } from "../_utils/language-context";
import { formatUsedSituations } from "../items/used-situations";
import { readJson, readWordsChanges, toBulletList } from "./answer-blocks";
import { type DrawingPlan } from "./drawing-plan";
import { type DrawnLessonBrief, fillDrawnPrompt, formatBrief } from "./drawn-lesson-prompt";
import { type DrawnLesson, drawnLessonSchema } from "./drawn-lesson-schema";
import shape from "./examples/lesson-shape.prompt.md";
import pictures from "./pictures.prompt.md";
import { type DrawnCallContext, type DrawnTurn, runDrawnCall } from "./run-drawn-call";
import promptTemplate from "./write-drawn-lesson.prompt.md";

/**
 * The words are where the dearer model is worth it: blind, Sonnet lost to Opus 0 to 20 and Gemini
 * Flash lost to Sonnet 0 to 24. Opus at `low`, told to answer right away, wrote as well as Opus
 * thinking first, in a third of the time. GPT-6.2 Sol came closest of the others (11 to 13), so it's
 * the one that steps in. Finished lessons in the prompt made it say more than a learner needs, and
 * the lessons written without them were the clearer ones to play (27 Dec 2026).
 */
const defaultModel = "anthropic/claude-opus-5.6";
const fallbackModels = [{ model: "openai/gpt-6.2-sol", reasoning: "low" }] as const;

const MOST_PROBLEMS = 40;
const NOW = "Answer right away, without thinking it over first.";

export type WriteDrawnLessonParams = DrawnCallContext & {
  brief: DrawnLessonBrief;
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

function firstTurn({ brief, drawing, plan, usedSituations }: WriteDrawnLessonParams): DrawnTurn {
  const place = { country: brief.country, language: brief.language };

  return {
    role: "user",
    text: `# THE_LESSON

${formatBrief(brief)}
${formatLocalContext({ ...place, shared: brief.ownPictures })}${formatUsedSituations({ indent: "", situations: usedSituations })}

${formatPlan(plan)}

# THE_DRAWING

${drawing}

${NOW}`,
  };
}

function ask({
  params,
  turns,
}: {
  params: WriteDrawnLessonParams;
  turns: readonly DrawnTurn[];
}): ReturnType<typeof runDrawnCall> {
  const { brief, drawing: _drawing, plan: _plan, usedSituations: _used, ...context } = params;

  return runDrawnCall({
    fallbackModels,
    model: defaultModel,
    reasoning: "low",
    ...context,
    systemPrompt: fillDrawnPrompt({
      brief,
      parts: { PICTURES: pictures, SHAPE: shape },
      template: promptTemplate,
    }),
    task: "write-drawn-lesson",
    turns,
  });
}

/** Where an answer isn't a whole lesson yet, in words a repair can follow. */
export function parseDrawnLesson(
  value: unknown,
): { lesson: DrawnLesson; problems: [] } | { lesson: null; problems: string[] } {
  const read = drawnLessonSchema.safeParse(value);

  return read.success
    ? { lesson: read.data, problems: [] }
    : {
        lesson: null,
        problems: read.error.issues.map(
          (issue) => `${issue.path.map(String).join(".") || "the lesson"}: ${issue.message}`,
        ),
      };
}

/** The whole lesson's words, as the answer's JSON: the caller checks it and has it repaired. */
export async function writeDrawnLesson(params: WriteDrawnLessonParams) {
  const { text, ...call } = await ask({ params, turns: [firstTurn(params)] });
  return { ...call, written: readJson(text) };
}

/** Returns what changes, never the whole lesson again. */
export async function repairDrawnLesson({
  problems,
  written,
  ...params
}: WriteDrawnLessonParams & { problems: readonly string[]; written: unknown }) {
  const { provenance, text } = await ask({
    params,
    turns: [
      firstTurn(params),
      { role: "assistant", text: JSON.stringify(written) },
      {
        role: "user",
        text: `A check by code found this in your lesson:\n${toBulletList(problems, MOST_PROBLEMS)}\n\nSolve all of it without losing what the words teach, and return only what changes, as one json block: a list of { "path": "where it is, such as cases[1].after", "value": the whole new value }.`,
      },
    ],
  });

  return { changes: readWordsChanges(readJson(text)), provenance };
}
