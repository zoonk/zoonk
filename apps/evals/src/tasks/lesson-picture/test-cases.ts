import { type TestCase } from "@/lib/types";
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
export const TEST_CASES: TestCase<never, LessonPictureInput>[] = pictures.map(
  ({ id, lost, ...userInput }) => ({
    expectations: lost
      ? "Production lost this picture: both drawings failed their check. It's kept now."
      : "Production kept this picture, and it's still kept.",
    id: `${lost ? "lost" : "kept"}-${id}`,
    origin: "production",
    userInput,
  }),
);
