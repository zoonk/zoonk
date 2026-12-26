import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type ContentStage } from "@zoonk/db/enums";
import { isJsonObject, parseJsonOrNull } from "@zoonk/utils/json";
import { findChoiceLimit } from "./reading-level";
import { getScreenTexts } from "./screen-texts";

/** What a tool's cards say. The rest of a card, such as why it goes there, is read one at a time. */
const CARD_TEXTS = new Set(["label", "name", "text"]);

function listCards(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => listCards(entry));
  }

  if (!isJsonObject(value)) {
    return [];
  }

  return Object.entries(value).flatMap(([key, entry]) => {
    if (typeof entry === "string") {
      return CARD_TEXTS.has(key) ? [entry] : [];
    }

    return listCards(entry);
  });
}

function listChoices(screen: WrittenScreen): string[] {
  const options = getScreenTexts(screen)
    .filter(({ role }) => role === "distractor" || role === "rightOption")
    .map(({ text }) => text);

  const content = screen.kind === "activity" ? parseJsonOrNull(screen.content) : null;
  return [...options, ...(isJsonObject(content) ? listCards(content.fields) : [])];
}

/** A young reader compares every choice with the others, so long ones that look alike lose them. */
export function findLongChoices({
  language,
  screen,
  stage,
}: {
  language: string;
  screen: WrittenScreen;
  stage?: ContentStage | null;
}): string[] {
  return listChoices(screen).flatMap((text) => {
    const limit = findChoiceLimit({ language, stage, text });

    return limit
      ? [
          `"${text}" is too long for a card or a choice at this age: at most ${limit} words. Say once, in the prompt or the picture, what every one of them repeats, and keep on each only what tells it from the others.`,
        ]
      : [];
  });
}
