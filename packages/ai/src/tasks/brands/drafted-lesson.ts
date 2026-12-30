import { replaceEmDashes } from "@zoonk/utils/em-dashes";
import { DEFAULT_LOCALE, getContentLocale } from "@zoonk/utils/locale";
import { repairMarkdown, toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { getRegister } from "../_utils/country-packs";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import linesPrompt from "./company-lesson-lines.prompt.md";

/** A result and nine steps, the most screens a company's lesson has. */
const MOST_STEPS = 9;

/** Larger than any control: what's marked is the whole picture, not the thing to press. */
const LARGEST_PRESS = 0.6;

const CLOSING_MARK = /[\s.。…!！]+$/u;

export const areaSchema = z.object({
  height: z.number(),
  width: z.number(),
  x: z.number(),
  y: z.number(),
});

/** Part of a picture, as shares of its width and height from its top left corner. */
export type DraftedArea = z.infer<typeof areaSchema>;

export type DraftedScreen = {
  line: string;
  press: DraftedArea | null;
  /** What the picture shows, for someone who can't see it. */
  shows: string;
};

export type DraftedLesson<Screen> = { button: string; screens: Screen[]; title: string };

/** Nothing in what someone sent shows a task done with a product, so asking again finds none either. */
export class NoStepsFoundError extends Error {
  override name = "NoStepsFoundError";
}

export function assertHasSteps({ steps }: { steps: readonly unknown[] }): void {
  if (steps.length === 0) {
    throw new NoStepsFoundError("Nothing to make a lesson from");
  }
}

export function fillDraftPrompt({
  language,
  template,
  variants,
}: {
  language: string;
  template: string;
  variants: Readonly<Record<string, boolean>>;
}): string {
  return fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template: `${selectPromptVariants({ template, variants }).trimEnd()}\n\n${linesPrompt}`,
  }).replaceAll("{{REGISTER}}", () =>
    getRegister({ locale: getContentLocale(language) ?? DEFAULT_LOCALE, variety: null }),
  );
}

export function takeSteps<Step>(steps: readonly Step[]): Step[] {
  return steps.slice(0, MOST_STEPS);
}

/** Bold stays, since it marks what someone looks for on the picture. */
export function tidyLine(text: string): string {
  return replaceEmDashes(repairMarkdown({ layout: "inline", text })).trim();
}

export function tidyHeading(text: string): string {
  return toPlainLine(text).replace(CLOSING_MARK, "");
}

const toShare = (value: number) => Math.min(1, Math.max(0, value));

/** Inside the picture, or null for one that marks nothing. */
export function tidyArea(area: DraftedArea | null): DraftedArea | null {
  if (!area || !Object.values(area).every((side) => Number.isFinite(side))) {
    return null;
  }

  const [x, y] = [toShare(area.x), toShare(area.y)];
  const width = toShare(area.x + area.width) - x;
  const height = toShare(area.y + area.height) - y;

  return width > 0 && height > 0 ? { height, width, x, y } : null;
}

export function tidyPress(press: DraftedArea | null): DraftedArea | null {
  const area = tidyArea(press);
  return area && area.width * area.height <= LARGEST_PRESS ? area : null;
}
