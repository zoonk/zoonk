import "server-only";
import { cacheLife } from "next/cache";
import { z } from "zod";
import { readSharedLibrary } from "../access/shared-library";

export const textToReadSchema = z.object({
  author: z.string().nullable(),
  id: z.string(),
  language: z.string(),
  level: z.number(),
  measure: z.string(),
  source: z.string().nullable(),
  text: z.string(),
  title: z.string(),
  words: z.number(),
});
export type TextToRead = z.output<typeof textToReadSchema>;

const SHOWN = {
  author: true,
  id: true,
  language: true,
  level: true,
  measure: true,
  source: true,
  text: true,
  title: true,
  words: true,
} as const;

/** The age someone starts the first year of school, whatever a country calls it. */
const FIRST_YEAR_AGE = 6;
/** A text a little over their year is a stretch, and one far under it is for whoever reads slowly. */
const YEARS_OVER = 1;
const YEARS_UNDER = 4;

/** Which texts suit an age, by how hard each one measured. */
function isRightLevel({ age, level }: { age: number; level: number }): boolean {
  const year = age - FIRST_YEAR_AGE + 1;
  return level <= year + YEARS_OVER && level > year - YEARS_UNDER;
}

/** Everyone's: a text we add shows within the hour. */
async function listTexts(languages: string[]): Promise<TextToRead[]> {
  "use cache";
  cacheLife("hours");

  return readSharedLibrary((db) =>
    db.readingText.findMany({
      orderBy: [{ level: "asc" }, { title: "asc" }],
      select: SHOWN,
      where: { language: { in: languages } },
    }),
  );
}

/** What a class could read aloud, the easiest first. */
export async function listTextsFor({
  age,
  languages,
}: {
  age: number | null;
  languages: string[];
}): Promise<TextToRead[]> {
  if (age === null) {
    return [];
  }

  const texts = await listTexts(languages);
  return texts.filter(({ level }) => isRightLevel({ age, level }));
}

export function readReadingText(id: string): Promise<TextToRead | null> {
  return readSharedLibrary((db) => db.readingText.findUnique({ select: SHOWN, where: { id } }));
}
