import "server-only";
import { z } from "zod";
import { REPAIR_FORMAT, readJson, readProgramChanges, toBulletList } from "./answer-blocks";
import { DRAWING_MODEL, formatRepair } from "./draw-lesson";
import rules from "./drawing-rules.prompt.md";
import { type DrawnLessonBrief, fillDrawnPrompt, formatBrief } from "./drawn-lesson-prompt";
import promptTemplate from "./edit-drawing.prompt.md";
import pictures from "./pictures.prompt.md";
import { type DrawnCallContext, type DrawnTurn, runDrawnCall } from "./run-drawn-call";

const LETTERS = ["A", "B", "C", "D"] as const;
const MOST_FOUND = 14;

/** A drawing as its editor sees it: the program, its main pictures on one sheet, and what a ruler found. */
export type SeenDrawing = {
  found: readonly string[];
  /** What each picture on the sheet is, in order. */
  labels: readonly string[];
  program: string;
  sheet: Uint8Array;
};

type EditorParams = DrawnCallContext & { brief: DrawnLessonBrief };

function formatLabels(labels: readonly string[]): string {
  return labels.map((label, index) => `${String(index + 1)}. ${label}`).join("; ");
}

function formatFound(found: readonly string[]): string {
  return found.length > 0
    ? `\n\nA ruler found, by the number of the picture:\n${toBulletList(found, MOST_FOUND)}`
    : "";
}

function ask({
  brief,
  turns,
  ...context
}: EditorParams & { turns: readonly DrawnTurn[] }): ReturnType<typeof runDrawnCall> {
  return runDrawnCall({
    ...context,
    model: DRAWING_MODEL,
    reasoning: "low",
    systemPrompt: fillDrawnPrompt({
      brief,
      parts: { PICTURES: pictures, RULES: rules },
      template: promptTemplate,
    }),
    task: "edit-drawing",
    turns,
  });
}

/**
 * Says what each drawing shows, then picks one and fixes it. The first look at its own pictures won
 * 20 to 4 against the drawing before it, and the second (`lookAgain`) 12 to 4; a third added nothing
 * (27 Dec 2026). With the choice asked first, it took the middle one 9 times of 12.
 */
export async function pickDrawing({
  brief,
  drawings,
  loved,
  ...context
}: EditorParams & {
  drawings: readonly SeenDrawing[];
  /** Drawings people love, from other lessons, as the bar. */
  loved: Uint8Array;
}) {
  const letters: string[] = LETTERS.slice(0, drawings.length);

  const described = drawings.map(
    ({ found, labels, program }, index) =>
      `# ${letters[index] ?? ""}\n\nIts sheet, image ${String(index + 1)}: ${formatLabels(labels)}.${formatFound(found)}\n\n\`\`\`tsx\n${program}\n\`\`\``,
  );

  const keys = letters.map((letter) => `"${letter}": ""`).join(", ");

  const { provenance, text } = await ask({
    ...context,
    brief,
    turns: [
      {
        images: [...drawings.map(({ sheet }) => sheet), loved],
        role: "user",
        text: `The lesson:\n\n${formatBrief(brief)}\n\n${described.join("\n\n")}\n\nThe last image shows drawings people love, from other lessons: yours hangs beside them.\n\nReturn only one json block: { ${keys}, "best": "", "changes": [] }. Under each letter, before you choose, write what somebody new sees in it and what they don't, 20 words at most; the order they come in means nothing. \`changes\` is a list of { "find": "text that's in the program exactly once, copied as it is", "replace": "what goes in its place" }.`,
      },
    ],
  });

  const answer = z.object({ best: z.string(), changes: z.unknown() }).safeParse(readJson(text));

  const best = answer.success ? letters.indexOf(answer.data.best) : -1;

  return {
    best: Math.max(0, best),
    changes: answer.success && best !== -1 ? readProgramChanges(answer.data.changes) : [],
    provenance,
  };
}

/** One more look, as somebody who has never studied it and then as an art director. */
export async function lookAgain({
  brief,
  drawing,
  ...context
}: EditorParams & { drawing: SeenDrawing }) {
  const { provenance, text } = await ask({
    ...context,
    brief,
    turns: [
      {
        images: [drawing.sheet],
        role: "user",
        text: `The lesson:\n\n${formatBrief(brief)}\n\nThis is the drawing that goes in:\n\n\`\`\`tsx\n${drawing.program}\n\`\`\`\n\nThe image is how it looks now: ${formatLabels(drawing.labels)}.${formatFound(drawing.found)}\n\nLook at it as somebody who has never studied this, and then as an art director. What still isn't right? Every field, value, id and place stays, and so does what each one ends in. ${REPAIR_FORMAT} The worst first, or [] when you'd put it in the lesson as it is.`,
      },
    ],
  });

  return { changes: readProgramChanges(readJson(text)), provenance };
}

/** Solves what the editor's own changes broke, or what a ruler still finds. */
export async function repairEdit({
  brief,
  problems,
  program,
  ...context
}: EditorParams & { problems: readonly string[]; program: string }) {
  const { provenance, text } = await ask({
    ...context,
    brief,
    turns: [
      {
        role: "user",
        text: `The lesson:\n\n${formatBrief(brief)}\n\nIts drawing:\n\n\`\`\`tsx\n${program}\n\`\`\`\n\n${formatRepair(problems)}`,
      },
    ],
  });

  return { changes: readProgramChanges(readJson(text)), provenance };
}
