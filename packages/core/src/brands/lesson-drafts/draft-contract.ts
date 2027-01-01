import { AcademyCourseKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { MAX_STEP_ID_LENGTH } from "../../library/steps/contract/content-schemas";
import {
  PLACE_KINDS,
  pictureAreaSchema,
} from "../../library/steps/contract/product-screen-schemas";
import { MAX_COMPANY_SCREENS } from "../lessons/contract";
import { coverChoiceSchema } from "../lessons/cover-icons";

export const MAX_ADDRESS = 2000;
export const MAX_NAME = 40;
export const MAX_ALT = 160;
export const MAX_SOURCE = 80;
export const MAX_BAR_VALUE = 20;
export const MAX_GUESSES = 4;
export const MAX_OTHER_WAYS = 3;

/** How many screens people take before they start leaving. */
const GOOD_LENGTH: Readonly<Record<AcademyCourseKind, number>> = { howTo: 6, why: 8 };

/** Far past any lesson's, so typing is never refused; `findDraftProblems` says what's too long. */
const MOST_TEXT = 2000;
export const MOST_CODE = 40_000;
const MOST_LINE = 5000;
const MOST_SCREENS = 40;
export const MOST_ROWS = 20;

const text = z.string().max(MOST_TEXT);
const code = z.string().max(MOST_CODE);
const rowId = z.string().min(1).max(MAX_STEP_ID_LENGTH);

/** The place a step is about, for someone to open as they do it. */
const linkField = z.strictObject({ label: text, url: text }).nullable().default(null);

const shownPicture = {
  /** What it shows, for someone who can't see it. Blank says what the screen's line does. */
  alt: text,
  /** An attachment's id, or a live lesson's picture's. */
  pictureId: uuidSchema().nullable(),
};

/** What someone looks for in the product, which the screen draws from its names. */
const placeSchema = z.strictObject({
  kind: z.enum(PLACE_KINDS),
  label: text,
  /** Where it is, as someone types it: “Settings > Billing”. */
  path: text,
  /** What someone types there. */
  value: text,
});

export type DraftPlace = z.infer<typeof placeSchema>;

const pictureScreenSchema = z.strictObject({
  ...shownPicture,
  frame: pictureAreaSchema.nullable(),
  id: uuidSchema(),
  link: linkField,
  /** Drawn while there's no picture. */
  place: placeSchema.nullable().default(null),
  ring: pictureAreaSchema.nullable(),
  text,
  type: z.literal("picture"),
});

const lineNumber = z.int().min(1).max(MOST_LINE);

const fileBlockSchema = z.strictObject({
  code,
  id: rowId,
  /** As a fence names it: `ts`, `yaml`. */
  language: z.string().max(MAX_NAME),
  /** The lines that matter. */
  marked: z.array(z.strictObject({ from: lineNumber, to: lineNumber })).max(MOST_ROWS),
  /** Where the file is, `src/app.ts`. Blank for code that's in no file. */
  name: text,
  type: z.literal("file"),
});

const terminalBlockSchema = z.strictObject({
  /** What someone types. Blank where a screen shows only what comes out. */
  commands: code,
  id: rowId,
  output: code,
  type: z.literal("terminal"),
});

const MOST_COLUMNS = 10;
const cells = z.array(text).max(MOST_COLUMNS);

/** Something to look up or compare, as the company's own material has it. */
const tableBlockSchema = z.strictObject({
  header: cells,
  id: rowId,
  rows: z.array(z.strictObject({ cells, id: rowId })).max(MOST_LINE),
  type: z.literal("table"),
});

const codeScreenSchema = z.strictObject({
  blocks: z
    .array(z.discriminatedUnion("type", [fileBlockSchema, tableBlockSchema, terminalBlockSchema]))
    .max(MOST_ROWS),
  /** What else may come out there, and what to do then. */
  fixes: z.array(z.strictObject({ fix: text, id: rowId, says: text })).max(MOST_ROWS),
  id: uuidSchema(),
  link: linkField,
  /** What to notice. */
  text,
  type: z.literal("code"),
  /** Why it's so, under the code. */
  why: text,
});

const barsScreenSchema = z.strictObject({
  /** `value` is as someone types it, its unit included: “35%”. */
  bars: z.array(z.strictObject({ id: rowId, name: text, value: text })).max(MOST_ROWS),
  id: uuidSchema(),
  source: text,
  text,
  type: z.literal("bars"),
});

const wayFields = { goodFor: text, name: text, stopsAt: text };

const compareScreenSchema = z.strictObject({
  id: uuidSchema(),
  others: z.array(z.strictObject({ ...wayFields, id: rowId })).max(MOST_ROWS),
  ours: z.strictObject(wayFields),
  text,
  type: z.literal("compare"),
});

const guessFields = { id: uuidSchema(), question: text, reveal: text };

const tryScreenSchema = z.strictObject({
  ...guessFields,
  options: z.array(z.strictObject({ id: rowId, isCorrect: z.boolean(), text })).max(MOST_ROWS),
  type: z.literal("try"),
});

const whichScreenSchema = z.strictObject({
  ...guessFields,
  options: z
    .array(z.strictObject({ ...shownPicture, id: rowId, isCorrect: z.boolean(), text }))
    .max(MOST_ROWS),
  type: z.literal("which"),
});

/** Cases someone puts where they go, one at a time. Its groups and cases keep the order they're in here. */
const sortScreenSchema = z.strictObject({
  cases: z.array(z.strictObject({ groupId: rowId, id: rowId, text, why: text })).max(MOST_ROWS),
  groups: z.array(z.strictObject({ id: rowId, name: text })).max(MOST_ROWS),
  ...guessFields,
  type: z.literal("sort"),
});

/** Something nobody has a picture of and nothing prints, which the line says by itself. */
const wordsScreenSchema = z.strictObject({
  id: uuidSchema(),
  link: linkField,
  text,
  type: z.literal("words"),
});

const draftScreenSchema = z.discriminatedUnion("type", [
  pictureScreenSchema,
  codeScreenSchema,
  barsScreenSchema,
  compareScreenSchema,
  tryScreenSchema,
  whichScreenSchema,
  sortScreenSchema,
  wordsScreenSchema,
]);

export const lessonDraftSchema = z.strictObject({
  action: z.strictObject({ label: text, url: text }),
  /** What stands beside its title on the page. Null until someone picks. */
  cover: coverChoiceSchema.nullable(),
  kind: z.enum(AcademyCourseKind),
  language: z.string().min(2).max(10),
  problemId: uuidSchema().nullable(),
  productId: uuidSchema().nullable(),
  screens: z.array(draftScreenSchema).max(MOST_SCREENS),
  title: text,
});

export type LessonDraft = z.infer<typeof lessonDraftSchema>;
export type LessonKind = LessonDraft["kind"];
export type DraftScreen = z.infer<typeof draftScreenSchema>;
export type ScreenOf<Type extends DraftScreen["type"]> = Extract<DraftScreen, { type: Type }>;
export type CodeBlock = ScreenOf<"code">["blocks"][number];

export type DraftPicture = {
  clip: { durationMs: number; url: string } | null;
  height: number;
  id: string;
  url: string;
  width: number;
};

export function listPictureIds({ screens }: Pick<LessonDraft, "screens">): string[] {
  const ids = screens.flatMap((screen) => {
    switch (screen.type) {
      case "picture":
        return [screen.pictureId];
      case "which":
        return screen.options.map(({ pictureId }) => pictureId);
      case "bars":
      case "code":
      case "compare":
      case "sort":
      case "try":
      case "words":
        return [];
      default:
        return screen satisfies never;
    }
  });

  return [...new Set(ids.filter((id) => id !== null))];
}

/** Someone who builds with a product stays for every file and command, as long as a lesson may be. */
export function getGoodLength({ kind, screens }: Pick<LessonDraft, "kind" | "screens">): number {
  return screens.some(({ type }) => type === "code") ? MAX_COMPANY_SCREENS : GOOD_LENGTH[kind];
}

export const saveLessonDraftSchema = z.strictObject({
  draft: lessonDraftSchema,
  /** The draft, or the lesson on the page it changes. */
  id: uuidSchema(),
  /** The draft as this person last had it from the server, so a colleague's words stay. */
  was: lessonDraftSchema,
});

export const publishLessonDraftSchema = z.strictObject({
  /** As whoever pressed has it, so nothing goes live that they haven't seen. */
  draft: lessonDraftSchema,
  id: uuidSchema(),
});

export const startLessonDraftSchema = z.strictObject({
  draft: lessonDraftSchema,
  /** Made on their device, so starting it twice starts one. */
  id: uuidSchema(),
});
