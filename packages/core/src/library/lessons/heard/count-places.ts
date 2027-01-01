import { type CountedThings, countThings } from "@zoonk/ai/tasks/images/counted-things";
import { z } from "zod";
import { layOutCounted } from "./counted-layout";
import { countOutLoud } from "./number-words";

/** One thing to count on a screen's picture: the box it has to itself, as shares of the picture, and its number. */
export const countedPlaceSchema = z.object({
  audioUrl: z.string().nullable(),
  height: z.number(),
  left: z.number(),
  /** The number as it's said, such as "two". */
  text: z.string(),
  top: z.number(),
  width: z.number(),
});

export type CountedPlace = z.infer<typeof countedPlaceSchema>;

/** Each thing a child can touch to count, in the order it's counted. Empty in a language nobody counts out loud in. */
export function placeCounted({
  counted,
  language,
  urls,
}: {
  counted: CountedThings;
  language: string;
  /** The clip of each line, by its text. */
  urls: ReadonlyMap<string, string>;
}): CountedPlace[] {
  const lines = countOutLoud({ language, total: countThings(counted) });

  if (lines.length === 0) {
    return [];
  }

  const { height, places, side, width } = layOutCounted({
    canvas: "landscape",
    groups: counted.groups,
  });

  return places.map(({ x, y }, index) => ({
    audioUrl: urls.get(lines[index] ?? "") ?? null,
    height: side / height,
    left: x / width,
    text: lines[index] ?? "",
    top: y / height,
    width: side / width,
  }));
}
