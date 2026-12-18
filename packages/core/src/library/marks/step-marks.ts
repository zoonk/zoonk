import { type MarksScreen } from "@zoonk/ai/tasks/lesson-marks/lesson-marks-schema";
import { isExampleQuote, isUnderlineQuote } from "@zoonk/ai/tasks/lesson-marks/mark-quotes";
import { type StepKind } from "@zoonk/db";
import { findCodeFences } from "@zoonk/utils/code-fence";
import { findMarkdownTables } from "@zoonk/utils/markdown-table";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LessonIcon } from "../icons/lesson-icon-contract";
import { type StepContentByKind, safeParseStepContent } from "../steps/contract/step-contract";
import { type StepMarks } from "./step-marks-contract";

export const iconNeedSchema = z.object({
  description: z.string(),
  name: z.string(),
  searchWords: z.array(z.string()),
});

/** `Step.marks`: what tagging found, with the icon linked once it's drawn. */
const savedStepMarksSchema = z.object({
  example: z.string().nullable(),
  iconId: uuidSchema().nullable(),
  iconNeed: iconNeedSchema.nullable().optional(),
  /** The icon `iconNeed` asks for isn't linked or given up yet. */
  iconPending: z.boolean(),
  ideaIndex: z.int().min(0).nullable(),
  underline: z.string().nullable(),
});

export type SavedStepMarks = z.infer<typeof savedStepMarksSchema>;

export type MarkedScreen =
  | { content: StepContentByKind["check"]; kind: "check" }
  | { content: StepContentByKind["explanation"]; kind: "explanation" }
  | { content: StepContentByKind["hook"]; kind: "hook" }
  | { content: StepContentByKind["typedAnswer"]; kind: "typedAnswer" }
  | { content: StepContentByKind["workedExample"]; kind: "workedExample" }
  | {
      content: unknown;
      kind: "activity" | "challenge" | "simulation" | "spokenAnswer" | "summary";
    };

export function readSavedStepMarks(marks: unknown): SavedStepMarks | null {
  const parsed = savedStepMarksSchema.safeParse(marks);
  return parsed.success ? parsed.data : null;
}

/** Screens tagging reads: the ones that teach, and the ones that ask about an idea. */
export function isTaggedScreen(screen: MarkedScreen): boolean {
  switch (screen.kind) {
    case "check":
    case "explanation":
    case "typedAnswer":
    case "workedExample":
      return true;
    case "hook":
      return screen.content.variant === "guess";
    case "activity":
    case "challenge":
    case "simulation":
    case "spokenAnswer":
    case "summary":
      return false;
    default:
      return false;
  }
}

function getMarkedText(screen: MarkedScreen): string | null {
  if (screen.kind === "explanation") {
    return screen.content.text;
  }

  return screen.kind === "workedExample" ? screen.content.problem : null;
}

/**
 * The players draw a table wherever one starts, even right under a line with a pipe in it, and a
 * code block across the text's width, which an icon beside it would narrow.
 */
function showsTableOrCode(text: string): boolean {
  return findMarkdownTables(text).length > 0 || findCodeFences(text.split(/\r?\n/u)).length > 0;
}

/** Icons add to a screen's visuals and never compete with one, a table or code in its text included. */
export function canShowIcon(screen: MarkedScreen): boolean {
  return (
    screen.kind === "explanation" &&
    !screen.content.image &&
    !screen.content.visual &&
    !screen.content.explore &&
    !showsTableOrCode(screen.content.text)
  );
}

/** The strip shows the idea's icon above the text, so the screen never shows that icon again. */
export function toStepMarks({
  icons,
  ideas,
  saved,
}: {
  icons: ReadonlyMap<string, LessonIcon>;
  ideas: readonly { iconId?: string | null }[];
  saved: SavedStepMarks;
}): StepMarks {
  const { example, iconId, ideaIndex, underline } = saved;
  const idea = ideaIndex === null ? undefined : ideas[ideaIndex];
  const icon = iconId && iconId !== idea?.iconId ? icons.get(iconId) : undefined;

  return { example, icon: icon ?? null, ideaIndex: idea ? ideaIndex : null, underline };
}

/**
 * A question's idea names its answer ("Procarionte" on a guess before its explanation), so only
 * teaching screens carry marks to the players; tagging still stores the idea of every screen.
 */
const NO_MARKS: StepMarks = { example: null, icon: null, ideaIndex: null, underline: null };

/** Keeps only what still fits the screen's content, which a learner's own version may change. */
export function fitStepMarks({
  marks,
  screen,
}: {
  marks: StepMarks;
  screen: MarkedScreen;
}): StepMarks {
  const text = getMarkedText(screen);

  if (text === null) {
    return NO_MARKS;
  }

  return {
    example: marks.example && isExampleQuote({ quote: marks.example, text }) ? marks.example : null,
    icon: canShowIcon(screen) ? marks.icon : null,
    ideaIndex: marks.ideaIndex,
    underline:
      marks.underline && isUnderlineQuote({ quote: marks.underline, text })
        ? marks.underline
        : null,
  };
}

export function parseMarkedScreen({
  content,
  kind,
}: {
  content: unknown;
  kind: StepKind;
}): MarkedScreen | null {
  if (kind === "explanation") {
    const parsed = safeParseStepContent(kind, content);
    return parsed.success ? { content: parsed.data, kind } : null;
  }

  if (kind === "workedExample") {
    const parsed = safeParseStepContent(kind, content);
    return parsed.success ? { content: parsed.data, kind } : null;
  }

  if (kind === "hook") {
    const parsed = safeParseStepContent(kind, content);
    return parsed.success ? { content: parsed.data, kind } : null;
  }

  if (kind === "check") {
    const parsed = safeParseStepContent(kind, content);
    return parsed.success ? { content: parsed.data, kind } : null;
  }

  if (kind === "typedAnswer") {
    const parsed = safeParseStepContent(kind, content);
    return parsed.success ? { content: parsed.data, kind } : null;
  }

  return null;
}

function questionText(screen: MarkedScreen): string {
  if (screen.kind === "check" || screen.kind === "typedAnswer") {
    return [screen.content.context, screen.content.question].filter(Boolean).join("\n");
  }

  return screen.kind === "hook" && screen.content.variant === "guess"
    ? screen.content.question
    : "";
}

export function toMarksScreen(screen: MarkedScreen): MarksScreen {
  if (screen.kind === "explanation" || screen.kind === "workedExample") {
    return {
      hasVisual: !canShowIcon(screen),
      kind: screen.kind,
      text: getMarkedText(screen) ?? "",
      title: screen.content.title ?? null,
    };
  }

  return {
    hasVisual: true,
    kind: screen.kind === "hook" ? "guess" : "question",
    text: questionText(screen),
    title: null,
  };
}
