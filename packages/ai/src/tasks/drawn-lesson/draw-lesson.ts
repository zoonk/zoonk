import "server-only";
import { REPAIR_FORMAT, toBulletList } from "./answer-blocks";
import promptTemplate from "./draw-lesson.prompt.md";
import { type DrawingDraft, writeDraft } from "./drawing-plan";
import { type DrawnLessonBrief, fillDrawnPrompt, formatBrief } from "./drawn-lesson-prompt";
import examples from "./examples/drawings.prompt.md";
import pictures from "./pictures.prompt.md";
import { type DrawnCallContext, runDrawnCall } from "./run-drawn-call";

/**
 * Taught by five drawings Opus made, Sonnet draws well enough to be asked once: the owners played its
 * lessons beside the best of three drawings with an editor, which cost twice as much, and chose these
 * (27 Dec 2026). Gemini Flash and Helium, GPT-6.1 Terra and Luna and GPT-6.2 Sol drew far worse, so no other
 * maker backs it up: when it can't draw, the lesson is written without a drawing.
 */
export const DRAWING_MODEL = "anthropic/claude-sonnet-5.6";

const MOST_PROBLEMS = 16;

const NOW =
  "Answer right away, without thinking it over first: `difference` is where you decide the view, and the program follows from it.";

export type DrawLessonParams = DrawnCallContext & { brief: DrawnLessonBrief };

export type RepairDrawingParams = DrawLessonParams & {
  draft: DrawingDraft;
  problems: readonly string[];
};

function formatRepair(problems: readonly string[]): string {
  return `Code found this:\n${toBulletList(problems, MOST_PROBLEMS)}\n\nSolve it by changing as few lines as you can. ${REPAIR_FORMAT}`;
}

function systemPromptFor(brief: DrawnLessonBrief): string {
  return fillDrawnPrompt({
    brief,
    parts: { EXAMPLES: examples, PICTURES: pictures },
    template: promptTemplate,
  });
}

/** One drawing of the lesson, with its plan. The caller runs it, checks it and has it repaired. */
export function drawLesson({ brief, ...context }: DrawLessonParams) {
  return runDrawnCall({
    model: DRAWING_MODEL,
    reasoning: "none",
    ...context,
    systemPrompt: systemPromptFor(brief),
    task: "draw-lesson",
    turns: [{ role: "user", text: `${formatBrief(brief)}\n\n${NOW}` }],
  });
}

/** Changes only the lines that don't work, in the same conversation it was drawn in. */
export function repairDrawing({ brief, draft, problems, ...context }: RepairDrawingParams) {
  return runDrawnCall({
    model: DRAWING_MODEL,
    reasoning: "none",
    ...context,
    systemPrompt: systemPromptFor(brief),
    task: "draw-lesson",
    turns: [
      { role: "user", text: `${formatBrief(brief)}\n\n${NOW}` },
      { role: "assistant", text: writeDraft(draft) },
      { role: "user", text: formatRepair(problems) },
    ],
  });
}
