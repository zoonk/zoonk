import { type LessonScreen } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type DrawnScreen } from "../drawn-screens";
import { getScreenTexts } from "./screen-texts";
import { getVisualProblems, pointsAtFigure } from "./visual-references";

const KINDS_WITH_PICTURES = new Set<WrittenScreen["kind"]>([
  "check",
  "explanation",
  "hookGuess",
  "hookText",
  "workedExample",
]);

const NUMBER_OPTION = /^\d$/u;

function asksAboutItsPictures(screen: WrittenScreen): boolean {
  return (
    screen.kind === "check" &&
    (Boolean(screen.image?.parts) || screen.options.some((option) => option.picture))
  );
}

export function canHaveImage({
  language,
  screen,
  specScreen,
}: {
  language: string;
  screen: WrittenScreen;
  specScreen: LessonScreen;
}): boolean {
  if (
    specScreen.visualKind !== "none" ||
    specScreen.visual !== null ||
    asksAboutItsPictures(screen)
  ) {
    return true;
  }

  if (!KINDS_WITH_PICTURES.has(screen.kind)) {
    return false;
  }

  const text = getScreenTexts(screen)
    .map((piece) => piece.text)
    .join("\n");

  return pointsAtFigure({ language, text });
}

export function getScreenVisualProblems({
  allowImage,
  explores,
  language,
  screen,
}: {
  allowImage: boolean;
  explores: boolean;
  language: string;
  screen: DrawnScreen;
}): string[] {
  if (screen.kind === "activity" || screen.kind === "mathCheck" || screen.kind === "wayBack") {
    return [];
  }

  const image = "image" in screen ? screen.image : null;
  const unplacedNumbers = allowImage ? findNumbersMissingFromAlt(screen) : [];
  const sharedPictures = findSharedOptionPictures(screen);

  return [
    ...getVisualProblems({
      canShowImage: screen.kind !== "typedAnswer",
      language,
      shown: {
        explores,
        hasImage: allowImage && image !== null,
        texts: getScreenTexts(screen).map((piece) => piece.text),
        visual: screen.visual,
      },
    }),
    ...(unplacedNumbers.length > 0
      ? [
          `Its options name ${unplacedNumbers.join(", ")} on the numbered picture, but the picture's \`alt\` never says where they sit. Learners who can't see the picture answer from the alt: say where each number sits and how that spot looks, without naming the part.`,
        ]
      : []),
    ...(sharedPictures.length > 0
      ? [
          `The options ${sharedPictures.join(", ")} show the same picture, so the learner can't tell them apart. Give each option a picture of only its own thing, or put one shared picture in the question's \`image\` and drop the option pictures.`,
        ]
      : []),
  ];
}

function findSharedOptionPictures(screen: WrittenScreen): string[] {
  if (screen.kind !== "check") {
    return [];
  }

  const prompts = screen.options.map((option) => option.picture?.prompt.trim().toLowerCase());

  return screen.options
    .filter((_option, index) => {
      const prompt = prompts[index];
      return prompt !== undefined && prompts.indexOf(prompt) !== prompts.lastIndexOf(prompt);
    })
    .map((option) => `"${option.text}"`);
}

function findNumbersMissingFromAlt(screen: WrittenScreen): string[] {
  if (screen.kind !== "check" || !screen.image?.parts) {
    return [];
  }

  const { alt } = screen.image;

  return screen.options
    .map((option) => option.text.trim())
    .filter(
      (text) => NUMBER_OPTION.test(text) && !new RegExp(`(?<!\\d)${text}(?!\\d)`, "u").test(alt),
    );
}
