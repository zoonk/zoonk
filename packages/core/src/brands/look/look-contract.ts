import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** Rounder than this and it's a pill. */
export const ROUNDEST_CORNER = 16;

export const TITLE_WEIGHTS = { max: 900, min: 300 };
export const TITLE_TRACKING = { max: 60, min: -60 };

const color = z.string().regex(/^#[\da-f]{6}$/u);

const colorsSchema = z.strictObject({
  button: color.meta({
    description: "What a main button is filled with. We pick its words' color",
  }),
  page: color.meta({ description: "What the page is painted" }),
  text: color.meta({
    description: "Its words. A faint one is drawn darker, until people can read it",
  }),
});

export type LookColors = z.infer<typeof colorsSchema>;

const faceSchema = z.strictObject({
  fontId: uuidSchema()
    .nullable()
    .meta({ description: "One of get_company's fonts. null for a face every device has" }),
  kind: z
    .enum(["mono", "sans", "serif"])
    .meta({ description: "What the device shows until the typeface is there, or instead of one" }),
});

export type LookFace = z.infer<typeof faceSchema>;

/** What a company's page wears. */
export const companyLookSchema = z
  .strictObject({
    colors: colorsSchema,
    corner: z
      .union([z.int().min(0).max(ROUNDEST_CORNER), z.literal("pill")])
      .meta({
        description: "The corner of a button, in px, or pill for one that's round at its ends",
      }),
    dark: colorsSchema
      .nullable()
      .meta({ description: "For whoever's device asks for dark. null shows colors to everyone" }),
    text: faceSchema,
    title: faceSchema.extend({
      tracking: z
        .int()
        .min(TITLE_TRACKING.min)
        .max(TITLE_TRACKING.max)
        .meta({ description: "Space between its letters, in thousandths of an em" }),
      weight: z.int().min(TITLE_WEIGHTS.min).max(TITLE_WEIGHTS.max),
    }),
  })
  .meta({ description: "The page's colors, corners and typefaces", id: "CompanyLook" });

export type CompanyLook = z.infer<typeof companyLookSchema>;

const FONT_FORMATS = ["opentype", "truetype", "woff", "woff2"] as const;

export type FontFormat = (typeof FONT_FORMATS)[number];

export const FONT_TYPES: Record<FontFormat, string> = {
  opentype: "font/otf",
  truetype: "font/ttf",
  woff: "font/woff",
  woff2: "font/woff2",
};

const LAST_CODE_POINT = 1_114_111;
const codePoint = z.int().min(0).max(LAST_CODE_POINT);

/** A regular and a bold one, for the letters of a few alphabets. */
export const MOST_FONT_FILES = 6;
export const MOST_FONT_BYTES = 400_000;

/** One file of a typeface, as `brand_fonts.files` keeps it. */
export const fontFilesSchema = z.array(
  z.strictObject({
    digest: z.string(),
    format: z.enum(FONT_FORMATS),
    /** The letters its website asks it for. Null for all it has. */
    letters: z.array(z.tuple([codePoint, codePoint])).nullable(),
    pathname: z.string(),
    weights: z.strictObject({ from: z.int(), to: z.int() }),
  }),
);

export type FontFile = z.infer<typeof fontFilesSchema>[number];

/** What its letters take up, as shares of their size. */
export const fontMetricsSchema = z.strictObject({
  ascent: z.number(),
  descent: z.number(),
  lineGap: z.number(),
  width: z.number().positive(),
});

export type FontMetrics = z.infer<typeof fontMetricsSchema>;
