import { lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import {
  compareSchema,
  pictureAreaSchema,
  productActionSchema,
} from "../../../library/steps/contract/product-screen-schemas";
import { type ReviewItem, type ScreenFigure, type ScreenPicture } from "./review-item";
import { type ReviewNames, type ReviewPicture } from "./review-names";

type ProductScreen = Extract<ReviewItem, { kind: "screen" }>;

const imageSchema = z.object({ alt: z.string(), prompt: z.string() });

function readShown(content: unknown) {
  const { action, compare, frame, image, ring, visual } = isJsonObject(content) ? content : {};
  const drawn = lessonVisualSchema.safeParse(visual).data;

  return {
    action: productActionSchema.safeParse(action).data,
    chart: drawn?.kind === "chart" ? drawn : null,
    compare: compareSchema.safeParse(compare).data ?? null,
    frame: pictureAreaSchema.safeParse(frame).data,
    image: imageSchema.safeParse(image).data,
    ring: pictureAreaSchema.safeParse(ring).data,
  };
}

/** Nobody drew a real picture, so its prompt is only an id. */
function isReal({ image }: ReturnType<typeof readShown>): boolean {
  return image !== undefined && isUuid(image.prompt);
}

export function toScreenPicture(picture: ReviewPicture | null, content: unknown) {
  const { frame, ring } = readShown(content);

  return (
    picture && ({ ...picture, frame: frame ?? null, ring: ring ?? null } satisfies ScreenPicture)
  );
}

type Pictures = ReviewNames["pictures"];

/** An option without its real picture, once that's shown beside it with what it says. */
function withoutRealPicture(option: unknown, pictures: Pictures): unknown {
  if (!isJsonObject(option)) {
    return option;
  }

  const { picture, ...words } = option;
  return pictures.has(imageSchema.safeParse(picture).data?.prompt ?? "") ? words : option;
}

/** A screen's words without what its pictures, its figure, its button and `readProduct` tell. */
export function withoutShown(content: unknown, pictures: Pictures): unknown {
  if (!isJsonObject(content)) {
    return content;
  }

  const shown = readShown(content);

  const {
    action: _action,
    compare,
    frame: _frame,
    image,
    options,
    ring: _ring,
    visual,
    ...words
  } = content;

  return {
    ...words,
    ...(compare !== undefined && !shown.compare && { compare }),
    ...(image !== undefined && !isReal(shown) && { image }),
    ...(options !== undefined && {
      options: Array.isArray(options)
        ? options.map((option: unknown) => withoutRealPicture(option, pictures))
        : options,
    }),
    ...(visual !== undefined && !shown.chart && { visual }),
  };
}

function toFigure({ chart, compare }: ReturnType<typeof readShown>): ScreenFigure | null {
  return chart || compare ? { chart, compare } : null;
}

/** Its button, its figure, what its picture says to people who can't see it, and whether that's a real one. */
export function readProduct({
  after,
  before,
}: {
  after: unknown;
  before: unknown;
}): Pick<ProductScreen, "button" | "facts" | "figure" | "isProduct"> {
  const [is, was] = [readShown(after), readShown(before)];
  const altOf = (shown: typeof is) => (isReal(shown) ? (shown.image?.alt ?? null) : null);
  const alt = { after: altOf(is), before: altOf(was), part: "alt" as const };

  return {
    button: { after: is.action ?? null, before: was.action ?? null },
    facts: after !== null && alt.after !== alt.before ? [alt] : [],
    figure: { after: toFigure(is), before: toFigure(was) },
    isProduct: isReal(is) || isReal(was),
  };
}

const optionsSchema = z.object({
  options: z.array(
    z.object({
      id: z.string(),
      picture: z.object({ alt: z.string(), prompt: z.string().optional() }).optional(),
    }),
  ),
});

/** A screen with the pictures saved for its options, when they aren't only named in its words. */
type PicturedScreen = {
  content: unknown;
  optionPictures?: readonly { mediaAssetId: string; optionId: string }[];
};

function readOptionPictures(
  { content, optionPictures = [] }: PicturedScreen,
  { pictures }: Pick<ReviewNames, "pictures">,
): (ReviewPicture | null)[] {
  const { options = [] } = optionsSchema.safeParse(content).data ?? {};

  return options.map(({ id, picture: request }) => {
    const saved = optionPictures.find(({ optionId }) => optionId === id)?.mediaAssetId;
    const picture = pictures.get(saved ?? request?.prompt ?? "");
    return picture ? { ...picture, alt: request?.alt ?? picture.alt } : null;
  });
}

/** What each option shows, by its place among them, since two can have the same words. */
export function listOptionPictures(
  { after, before }: { after: PicturedScreen; before: PicturedScreen },
  names: Pick<ReviewNames, "pictures">,
): ProductScreen["optionPictures"] {
  const [is, was] = [readOptionPictures(after, names), readOptionPictures(before, names)];

  return Array.from({ length: Math.max(is.length, was.length) }, (_, index) => ({
    after: is[index] ?? null,
    before: was[index] ?? null,
    index,
  })).filter((option) => option.after ?? option.before);
}
