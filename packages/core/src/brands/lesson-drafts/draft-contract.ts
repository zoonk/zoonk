import { AcademyCourseKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { MAX_STEP_ID_LENGTH } from "../../library/steps/contract/content-schemas";
import { pictureAreaSchema } from "../../library/steps/contract/product-screen-schemas";

export const MAX_ADDRESS = 2000;
export const MAX_NAME = 40;
export const MAX_ALT = 160;
export const MAX_SOURCE = 80;
export const MAX_GUESSES = 4;
export const MAX_OTHER_WAYS = 3;

/** How many screens people take before they start leaving. */
export const GOOD_LENGTH: Readonly<Record<AcademyCourseKind, number>> = { howTo: 6, why: 8 };

/** Far past any lesson's, so typing is never refused; `findDraftProblems` says what's too long. */
const MOST_TEXT = 2000;
const MOST_SCREENS = 40;
const MOST_ROWS = 20;

const text = z.string().max(MOST_TEXT);
const rowId = z.string().min(1).max(MAX_STEP_ID_LENGTH);

const shownPicture = {
  /** What it shows, for someone who can't see it. Blank says what the screen's line does. */
  alt: text,
  /** An attachment's id, or a live lesson's picture's. */
  pictureId: uuidSchema().nullable(),
};

const pictureScreenSchema = z.strictObject({
  ...shownPicture,
  frame: pictureAreaSchema.nullable(),
  id: uuidSchema(),
  ring: pictureAreaSchema.nullable(),
  text,
  type: z.literal("picture"),
});

const barsScreenSchema = z.strictObject({
  /** `value` is as someone types it, its unit included: “35%”. */
  bars: z.array(z.strictObject({ id: rowId, name: text, value: text })).max(MOST_ROWS),
  id: uuidSchema(),
  /** Who counted, and when. */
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

const draftScreenSchema = z.discriminatedUnion("type", [
  pictureScreenSchema,
  barsScreenSchema,
  compareScreenSchema,
  tryScreenSchema,
  whichScreenSchema,
]);

/** A page's lesson as someone is making it, whatever is still missing. */
export const lessonDraftSchema = z.strictObject({
  /** The last screen's button. */
  action: z.strictObject({ label: text, url: text }),
  kind: z.enum(AcademyCourseKind),
  language: z.string().min(2).max(10),
  /** What people asked that it answers. */
  problemId: uuidSchema().nullable(),
  productId: uuidSchema().nullable(),
  screens: z.array(draftScreenSchema).max(MOST_SCREENS),
  title: text,
});

export type LessonDraft = z.infer<typeof lessonDraftSchema>;
export type LessonKind = LessonDraft["kind"];
export type DraftScreen = z.infer<typeof draftScreenSchema>;
export type ScreenOf<Type extends DraftScreen["type"]> = Extract<DraftScreen, { type: Type }>;

/** A picture a draft names, as the team sees it. */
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
      case "compare":
      case "try":
        return [];
      default:
        return screen satisfies never;
    }
  });

  return [...new Set(ids.filter((id) => id !== null))];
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
