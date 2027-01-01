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

export const PLACE_KINDS = ["choose", "keys", "open", "press", "see", "turnOn", "type"] as const;

const MAX_PATH = 4;

export const productPlaceSchema = z
  .object({
    kind: z
      .enum(PLACE_KINDS)
      .meta({
        description:
          "What someone does there: `choose` an option of a setting; press `keys`, such as `Ctrl+Enter`; `open` a page, a menu, a file or an address; `press` a button; `see` words that come up; `turnOn` a setting; `type` something in a field",
      }),
    label: labelSchema.meta({ description: "Its own name, as the product writes it" }),
    path: z
      .array(labelSchema)
      .max(MAX_PATH)
      .meta({
        description:
          "Where it is, from the outside in: “Settings”, then “Billing”. An option ends with its setting's name",
      }),
    value: optionTextSchema
      .optional()
      .meta({ description: "What someone types in that field. Only for `type`" }),
  })
  .strict()
  .meta({
    description:
      "What someone looks for on a screen of the product that nobody has a picture of, for the screen to draw from its names",
  });

export type ProductPlace = z.infer<typeof productPlaceSchema>;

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
