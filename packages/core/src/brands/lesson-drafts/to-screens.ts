import { withoutBold } from "@zoonk/utils/bold-parts";
import { type StepContentByKind } from "../../library/steps/contract/step-contract";
import { toActionUrl } from "./action-address";
import { readBarValue } from "./bar-value";
import { toLine, writeCodeText } from "./code-text";
import { type DraftScreen, type LessonDraft, type ScreenOf } from "./draft-contract";

type Explanation = { content: StepContentByKind["explanation"]; kind: "explanation" };

type Sort = {
  content: Extract<StepContentByKind["activity"], { template: "categorize" }>;
  kind: "activity";
};

type Guess = { content: StepContentByKind["hook"]; kind: "hook" };

export type WrittenScreen = (Explanation | Guess | Sort) & {
  id: string;
  optionPictures: Record<string, string>;
  pictureId: string | null;
};

/** Nobody drew it, so `prompt` only tells one picture from another. */
function toImage({ alt, line, pictureId }: { alt: string; line: string; pictureId: string }) {
  return { alt: toLine(alt) || toLine(withoutBold(line)) || pictureId, prompt: pictureId };
}

type Action = StepContentByKind["explanation"]["action"];

/** Only a name that says something, so a screen without one goes by its words. */
function toTitle(name = ""): { title?: string } {
  const title = toLine(name);
  return title ? { title } : {};
}

function toAction({ label, url }: { label: string; url: string }): Action {
  const address = toActionUrl(url);
  return address ? { label: toLine(label), url: address } : undefined;
}

function writePicture(
  { alt, frame, link, name, pictureId, ring, text, video }: ScreenOf<"picture">,
  last: Action,
): Explanation {
  const action = last ?? (link ? toAction(link) : undefined);

  return {
    content: {
      ...(action && { action }),
      ...(pictureId && {
        image: toImage({ alt, line: text, pictureId }),
        ...(frame && { frame }),
        // Under the button into the product, there's one thing to press.
        ...(ring && !last && { ring }),
        ...(video && { video }),
      }),
      ...toTitle(name),
      text: toLine(text),
    },
    kind: "explanation",
  };
}

function writeCode(screen: ScreenOf<"code">, last: Action, language: string): Explanation {
  const action = last ?? (screen.link ? toAction(screen.link) : undefined);

  return {
    content: {
      ...(action && { action }),
      ...toTitle(screen.name),
      text: writeCodeText(screen, language),
    },
    kind: "explanation",
  };
}

function writeWords({ link, name, text }: ScreenOf<"words">, last: Action): Explanation {
  const action = last ?? (link ? toAction(link) : undefined);

  return {
    content: { ...(action && { action }), ...toTitle(name), text: toLine(text) },
    kind: "explanation",
  };
}

function writeBars(
  { bars, name: title, source, text }: ScreenOf<"bars">,
  language: string,
): Explanation {
  const values = bars.map(({ value }) => readBarValue({ language, value }));

  return {
    content: {
      ...toTitle(title),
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

function writeSort({ cases, groups, question, reveal }: ScreenOf<"sort">): Sort {
  return {
    content: {
      check: { explanation: toLine(reveal), kind: "interaction" },
      fields: {
        // Nobody reads a rule here: each case says its own why.
        groups: groups.map(({ id, name }) => ({ id, label: toLine(name), rule: toLine(name) })),
        items: cases.map(({ groupId, id, text, why }) => ({
          groupId,
          id,
          text: toLine(text),
          why: toLine(why),
        })),
      },
      prompt: toLine(question),
      template: "categorize",
    },
    kind: "activity",
  };
}

function writeScreen(
  screen: DraftScreen,
  { action, language }: { action: Action; language: string },
): Explanation | Guess | Sort {
  switch (screen.type) {
    case "picture":
      return writePicture(screen, action);
    case "code":
      return writeCode(screen, action, language);
    case "bars":
      return writeBars(screen, language);
    case "compare":
      return {
        content: {
          compare: { others: screen.others.map((way) => toWay(way)), ours: toWay(screen.ours) },
          ...toTitle(screen.name),
          text: toLine(screen.text),
        },
        kind: "explanation",
      };
    case "sort":
      return writeSort(screen);
    case "try":
    case "which":
      return writeGuess(screen);
    case "words":
      return writeWords(screen, action);
    default:
      return screen satisfies never;
  }
}

export function toWrittenScreens({ action, language, screens }: LessonDraft): WrittenScreen[] {
  const button = toAction(action);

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
