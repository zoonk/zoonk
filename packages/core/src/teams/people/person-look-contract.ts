import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** The faces somebody can pick for themselves. The app draws each, so one may be redrawn and never taken out. */
export const DRAWN_FACES = [
  "acorn",
  "brook",
  "clover",
  "dune",
  "ember",
  "fern",
  "harbor",
  "juniper",
  "maple",
  "pebble",
  "reed",
  "willow",
] as const;

export type DrawnFace = (typeof DRAWN_FACES)[number];

/** Only what shows: a photo under the face they picked never leaves here. Both null: their initials. */
export const personLookSchema = z.object({
  drawnFace: z.enum(DRAWN_FACES).nullable(),
  photo: z.string().nullable(),
});

export type PersonLook = z.output<typeof personLookSchema>;

/** Somebody a page shows by their face and their name. */
export const shownPersonSchema = z.object({
  id: uuidSchema(),
  look: personLookSchema,
  name: z.string(),
});

export type ShownPerson = z.output<typeof shownPersonSchema>;

/** The column is text, so one we don't know shows as none. */
export function toDrawnFace(face: string | null): DrawnFace | null {
  return DRAWN_FACES.find((one) => one === face) ?? null;
}
