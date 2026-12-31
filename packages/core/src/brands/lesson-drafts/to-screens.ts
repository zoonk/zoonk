import { withoutBold } from "@zoonk/utils/bold-parts";
import { type StepContentByKind } from "../../library/steps/contract/step-contract";
import { toActionUrl } from "./action-address";
import { readBarValue } from "./bar-value";
import { type DraftScreen, type LessonDraft, type ScreenOf } from "./draft-contract";

type Explanation = { content: StepContentByKind["explanation"]; kind: "explanation" };
type Guess = { content: StepContentByKind["hook"]; kind: "hook" };

/** A screen as the player reads it, with the pictures it names by their ids. */
export type WrittenScreen = (Explanation | Guess) & {
  id: string;
  /** By the option that shows it. */
  optionPictures: Record<string, string>;
  pictureId: string | null;
};

/** A page's words are one line each, however someone typed or pasted them. */
export const toLine = (text: string) => text.trim().replaceAll(/\s+/gu, " ");

/** Nobody drew it, so `prompt` only tells one picture from another. */
function toImage({ alt, line, pictureId }: { alt: string; line: string; pictureId: string }) {
  return { alt: toLine(alt) || toLine(withoutBold(line)) || pictureId, prompt: pictureId };
}

function writePicture(
  { alt, frame, pictureId, ring, text }: ScreenOf<"picture">,
  action: StepContentByKind["explanation"]["action"],
): Explanation {
  return {
    content: {
      ...(action && { action }),
      ...(pictureId && {
        image: toImage({ alt, line: text, pictureId }),
        ...(frame && { frame }),
        // Under the button into the product, there's one thing to press.
        ...(ring && !action && { ring }),
      }),
      text: toLine(text),
    },
    kind: "explanation",
  };
}

function writeBars({ bars, source, text }: ScreenOf<"bars">, language: string): Explanation {
  const values = bars.map(({ value }) => readBarValue({ language, value }));

  return {
    content: {
      text: toLine(text),
      visual: {
        axisStart: null,
        categories: bars.map(({ name }) => toLine(name)),
        categoryLabel: "",
        chart: "bar",
        kind: "chart",
        series: [{ name: "", values: values.map((read) => read?.number ?? 0) }],
        source: toLine(source),
        title: toLine(withoutBold(text)),
        unit: values[0]?.unit || null,
        valueLabel: "",
      },
    },
    kind: "explanation",
  };
}

const toWay = ({ goodFor, name, stopsAt }: ScreenOf<"compare">["ours"]) => ({
  goodFor: toLine(goodFor),
  name: toLine(name),
  stopsAt: toLine(stopsAt),
});

function writeGuess(screen: ScreenOf<"try"> | ScreenOf<"which">): Guess {
  return {
    content: {
      options: screen.options.map((option) => ({
        id: option.id,
        isCorrect: option.isCorrect,
        ...("pictureId" in option &&
          option.pictureId && {
            picture: toImage({ ...option, line: option.text, pictureId: option.pictureId }),
          }),
        text: toLine(option.text),
      })),
      question: toLine(screen.question),
      reveal: toLine(screen.reveal),
      variant: "guess",
    },
    kind: "hook",
  };
}

function writeScreen(
  screen: DraftScreen,
  { action, language }: { action: StepContentByKind["explanation"]["action"]; language: string },
): Explanation | Guess {
  switch (screen.type) {
    case "picture":
      return writePicture(screen, action);
    case "bars":
      return writeBars(screen, language);
    case "compare":
      return {
        content: {
          compare: { others: screen.others.map((way) => toWay(way)), ours: toWay(screen.ours) },
          text: toLine(screen.text),
        },
        kind: "explanation",
      };
    case "try":
    case "which":
      return writeGuess(screen);
    default:
      return screen satisfies never;
  }
}

/** What a draft without problems says, screen by screen. */
export function toWrittenScreens({ action, language, screens }: LessonDraft): WrittenScreen[] {
  const url = toActionUrl(action.url);
  const button = url ? { label: toLine(action.label), url } : undefined;

  return screens.map((screen, index) => ({
    ...writeScreen(screen, { action: index === screens.length - 1 ? button : undefined, language }),
    id: screen.id,
    optionPictures:
      screen.type === "which"
        ? Object.fromEntries(
            screen.options.flatMap(({ id, pictureId }) => (pictureId ? [[id, pictureId]] : [])),
          )
        : {},
    pictureId: screen.type === "picture" ? screen.pictureId : null,
  }));
}
