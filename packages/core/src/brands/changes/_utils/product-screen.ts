import { isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import {
  pictureAreaSchema,
  productActionSchema,
} from "../../../library/steps/contract/product-screen-schemas";
import { type ReviewItem, type ScreenPicture } from "./review-item";
import { type ReviewPicture } from "./review-names";

type Facts = Extract<ReviewItem, { kind: "screen" }>["facts"];

const imageSchema = z.object({ alt: z.string(), prompt: z.string() });

function readShown(content: unknown) {
  const { action, frame, image, ring } = isJsonObject(content) ? content : {};

  return {
    action: productActionSchema.safeParse(action).data,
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

/** A screen's words without what its picture and `readProductFacts` tell. */
export function withoutShown(content: unknown): unknown {
  if (!isJsonObject(content)) {
    return content;
  }

  const { action: _action, frame: _frame, image, ring: _ring, ...words } = content;
  return isReal(readShown(content)) ? words : { ...words, ...(image !== undefined && { image }) };
}

function sayButton({ action }: ReturnType<typeof readShown>): string | null {
  return action ? `${action.label}\n${action.url}` : null;
}

/** What its picture says to people who can't see it, and where its button goes. */
export function readProductFacts({ after, before }: { after: unknown; before: unknown }): Facts {
  const [is, was] = [readShown(after), readShown(before)];
  const altOf = (shown: typeof is) => (isReal(shown) ? (shown.image?.alt ?? null) : null);

  return [
    { after: altOf(is), before: altOf(was), part: "alt" as const },
    { after: sayButton(is), before: sayButton(was), part: "button" as const },
  ].filter((fact) => fact.after !== fact.before);
}
