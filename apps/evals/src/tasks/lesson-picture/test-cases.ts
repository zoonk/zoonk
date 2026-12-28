import { type TestCase } from "@/lib/types";
import maps from "./maps.json" with { type: "json" };
import pictures from "./pictures.json" with { type: "json" };

export type LessonPictureInput = {
  alt: string;
  category: string | null;
  context: string;
  language: string;
  request: string;
  screenText: string;
};

/**
 * Published Library screens, as their lesson asked for the picture. `lost` ones lost theirs in
 * production (both drawings rejected); the rest are recent pictures that were kept, so a change
 * that saves one kind can't quietly lose another.
 */
const PRODUCTION_CASES: TestCase<never, LessonPictureInput>[] = pictures.map(
  ({ id, lost, ...userInput }) => ({
    expectations: lost
      ? "Production lost this picture: both drawings failed their check. It's kept now."
      : "Production kept this picture, and it's still kept.",
    id: `${lost ? "lost" : "kept"}-${id}`,
    origin: "production",
    userInput,
  }),
);

/** Written like the map requests production lost, about other places. */
const MAP_CASES: TestCase<never, LessonPictureInput>[] = maps.map(({ id, ...userInput }) => ({
  expectations:
    "The picture is kept, and every coastline, border and place in it is where it really is.",
  id: `map-${id}`,
  userInput,
}));

export const TEST_CASES = [...PRODUCTION_CASES, ...MAP_CASES];
