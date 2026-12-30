import { z } from "zod";
import { labelSchema, optionTextSchema } from "./content-schemas";

const MAX_OTHER_WAYS = 3;

/** What rounding to a few decimals can add to two shares that fill a side. */
const ROUNDING = 0.001;

const shareSchema = z.number().min(0).max(1);
const lengthSchema = z.number().positive().max(1);

export const pictureAreaSchema = z
  .object({ height: lengthSchema, width: lengthSchema, x: shareSchema, y: shareSchema })
  .strict()
  .refine(({ width, x }) => x + width <= 1 + ROUNDING, {
    error: "The area goes past the picture's right edge",
    path: ["width"],
  })
  .refine(({ height, y }) => y + height <= 1 + ROUNDING, {
    error: "The area goes past the picture's bottom edge",
    path: ["height"],
  })
  .meta({
    description:
      "A part of the screen's picture, as shares of the whole picture's width and height, from its top left corner",
  });

export type PictureArea = z.infer<typeof pictureAreaSchema>;

/** A page, a phone number or an address to write to. */
const ACTION_PROTOCOL = /^(?:https|mailto|tel)$/u;

const MAX_ACTION_URL = 2000;

export const productActionSchema = z
  .object({
    label: labelSchema.meta({ description: "The button's words, such as “Try the fold”" }),
    url: z
      .url({ protocol: ACTION_PROTOCOL })
      .max(MAX_ACTION_URL)
      .meta({ description: "What it opens: an `https:`, `tel:` or `mailto:` address" }),
  })
  .strict()
  .meta({ description: "The way into the company's product, on a lesson's last screen" });

export type ProductAction = z.infer<typeof productActionSchema>;

const waySchema = z
  .object({
    goodFor: optionTextSchema.meta({ description: "What this way does well" }),
    name: labelSchema.meta({ description: "How people do it, such as “A prep book”" }),
    stopsAt: optionTextSchema.meta({ description: "Where this way stops helping" }),
  })
  .strict();

/** Ours stands apart from the others, so it always has its own limit written beside theirs. */
export const compareSchema = z
  .object({ others: z.array(waySchema).min(1).max(MAX_OTHER_WAYS), ours: waySchema })
  .strict()
  .meta({ description: "The ways people do something, the company's product last" });

export type Compare = z.infer<typeof compareSchema>;
