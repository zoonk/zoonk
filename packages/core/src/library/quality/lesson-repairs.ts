import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { findSharedPicture } from "@zoonk/ai/tasks/lesson-spec/lesson-visuals";
import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { wrapBareLatex } from "@zoonk/utils/bare-latex";
import { getContentFormattingLocale } from "@zoonk/utils/content-place";
import { repairNegativeMoney } from "@zoonk/utils/negative-money";
import { type TextLayout } from "@zoonk/utils/text-flaws";
import { repairMarkdown, repairTerminalPunctuation } from "@zoonk/utils/text-repairs";
import { dropEquivalentOptions } from "../_utils/option-checks";
import { getQuotableTexts, holdsQuote } from "../steps/question-bases";
import { findArithmeticErrors } from "./_utils/arithmetic";
import { findLessonPhrases } from "./_utils/lesson-phrases";
import { findTextFlaws } from "./_utils/screen-flaws";
import { mapScreenTexts } from "./_utils/screen-texts";
import { getVisualProblems } from "./_utils/visual-references";
import { normalizeMapVisual } from "./map-visuals";

const MIN_OPTIONS = 2;
const SHOWS_NOTHING = { explores: false, hasImage: false, visual: null };

/** Every text gets the same repairs, so a quote still matches the sentence it cites. */
function repairProse({ layout, text }: { layout: TextLayout; text: string }): string {
  return repairNegativeMoney({
    text: repairMarkdown({ layout, text: repairTerminalPunctuation(text) }),
  });
}

function repairText({ layout, text }: { layout: TextLayout; text: string }): string {
  return wrapBareLatex({ layout, text: repairProse({ layout, text }) });
}

/** @internal Its tests repair one screen. */
export function repairScreenText(screen: WrittenScreen): WrittenScreen {
  return mapScreenTexts(screen, ({ layout, text }) =>
    layout ? repairText({ layout, text }) : text,
  );
}

/**
 * A quote must match its screen's repaired sentence character for character, and whether a power
 * there was wrapped depends on the rest of its line (a power the code can't wrap leaves the whole
 * line as written), so the quote follows the screen it cites.
 */
function repairBasisQuote({
  screen,
  screens,
}: {
  screen: WrittenScreen;
  screens: readonly WrittenScreen[];
}): WrittenScreen {
  if (screen.kind !== "check" && screen.kind !== "mathCheck" && screen.kind !== "typedAnswer") {
    return screen;
  }

  if (!screen.basis) {
    return screen;
  }

  const quote = repairProse({ layout: "inline", text: screen.basis.quote });
  const wrapped = wrapBareLatex({ layout: "inline", text: quote });

  const isWrapped = holdsQuote({
    quote: wrapped,
    texts: getQuotableTexts(screens[screen.basis.screen - 1]),
  });

  return { ...screen, basis: { ...screen.basis, quote: isWrapped ? wrapped : quote } };
}

function keepDistinct<TOption extends { isCorrect: boolean; text: string }>({
  language,
  options,
}: {
  language: string;
  options: TOption[];
}): TOption[] {
  const distinct = dropEquivalentOptions({ language, options });
  return distinct.length >= MIN_OPTIONS ? distinct : options;
}

function repairOptions({
  language,
  screen,
}: {
  language: string;
  screen: WrittenScreen;
}): WrittenScreen {
  if (screen.kind === "check") {
    return { ...screen, options: keepDistinct({ language, options: screen.options }) };
  }

  if (screen.kind === "hookGuess") {
    return { ...screen, options: keepDistinct({ language, options: screen.options }) };
  }

  return screen;
}

function repairMap({
  language,
  screen,
}: {
  language: string;
  screen: WrittenScreen;
}): WrittenScreen {
  if (!("visual" in screen) || screen.visual?.kind !== "map") {
    return screen;
  }

  return { ...screen, visual: normalizeMapVisual({ language, visual: screen.visual }) };
}

/**
 * The everyday example helps a screen that already teaches its idea without it, so one that would
 * fail the lesson's checks is left out instead of sending the lesson to a paid fix.
 */
function dropFlawedExample({
  language,
  locale,
  screen,
}: {
  language: string;
  locale: string;
  screen: WrittenScreen;
}): WrittenScreen {
  if (screen.kind !== "explanation" || !screen.everydayExample) {
    return screen;
  }

  const text = screen.everydayExample;

  const phrases = findLessonPhrases({ language, text });

  const isFlawed =
    phrases.filler.length > 0 ||
    phrases.framing.length > 0 ||
    findTextFlaws({ layout: "blocks", text }).length > 0 ||
    findArithmeticErrors({ locale, text }).length > 0 ||
    getVisualProblems({ language, shown: { ...SHOWS_NOTHING, texts: [text] } }).length > 0;

  return isFlawed ? { ...screen, everydayExample: null } : screen;
}

type PictureRequest = { alt: string; prompt: string };

function getPicture(screen: WrittenScreen | undefined): PictureRequest | null {
  return screen && screen.kind !== "check" && "image" in screen ? screen.image : null;
}

/**
 * A screen planned to keep the picture the screens before it show gets that exact picture, so the
 * app draws it once and the learner sees the same one while the screens explain more of it.
 */
function repeatSharedPictures({
  screens,
  spec,
}: {
  screens: readonly WrittenScreen[];
  spec: LessonSpec;
}): WrittenScreen[] {
  return screens.map((screen, index) => {
    const first = findSharedPicture(spec.screens, index);
    const image = first === null ? null : getPicture(screens[first]);

    return image && screen.kind !== "check" && "image" in screen ? { ...screen, image } : screen;
  });
}

export function repairWrittenLesson({
  country = null,
  language,
  lesson,
  spec,
}: {
  /** The country the lesson is set in; null is its language's own. */
  country?: string | null;
  language: string;
  lesson: WrittenLesson;
  spec: LessonSpec;
}): WrittenLesson {
  const locale = getContentFormattingLocale({ country, language });

  const repaired = lesson.screens.map((screen) =>
    dropFlawedExample({ language, locale, screen: repairScreenText(screen) }),
  );

  const screens = repaired.map((screen) =>
    repairMap({
      language,
      screen: repairOptions({ language, screen: repairBasisQuote({ screen, screens: repaired }) }),
    }),
  );

  return {
    ...lesson,
    screens: repeatSharedPictures({ screens, spec }),
    summary: {
      ...lesson.summary,
      ideas: lesson.summary.ideas.map((idea) => ({
        ...idea,
        text: repairText({ layout: "inline", text: idea.text }),
      })),
    },
  };
}
