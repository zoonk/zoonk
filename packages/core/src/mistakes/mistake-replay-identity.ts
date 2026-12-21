import { isJsonObject } from "@zoonk/utils/json";
import { type MistakeReplay } from "./mistake-replay";

function orderedContent(content: unknown): unknown {
  if (!isJsonObject(content) || !Array.isArray(content.options)) {
    return content;
  }

  const options = content.options.toSorted((left, right) => {
    const first = isJsonObject(left) ? JSON.stringify(left.id ?? left.text) : JSON.stringify(left);

    const second = isJsonObject(right)
      ? JSON.stringify(right.id ?? right.text)
      : JSON.stringify(right);

    return first.localeCompare(second);
  });

  return { ...content, options };
}

function questionContent(replay: MistakeReplay): unknown {
  if (replay.kind === "item") {
    const { content, format, set } = replay.item;
    const image = "image" in replay.item ? replay.item.image : null;

    return {
      content: orderedContent(content),
      format,
      image,
      math: replay.math ?? null,
      set: set ?? null,
    };
  }

  const { step } = replay.lesson;

  if ("exercise" in step) {
    const { content, sentence, word } = step.exercise;
    return { content: orderedContent(content), kind: step.kind, sentence, word };
  }

  return { content: orderedContent(step.content), kind: step.kind };
}

/** One string per question, the same for any two replays that ask it, whatever order their fields came in. */
export function getMistakeQuestionKey(replay: MistakeReplay): string {
  return JSON.stringify(questionContent(replay), (_key, value: unknown) =>
    isJsonObject(value)
      ? Object.fromEntries(
          Object.entries(value).toSorted(([left], [right]) => (left < right ? -1 : 1)),
        )
      : value,
  );
}

export function isSameMistakeQuestion({
  answered,
  saved,
}: {
  answered: MistakeReplay;
  saved: MistakeReplay;
}): boolean {
  return getMistakeQuestionKey(answered) === getMistakeQuestionKey(saved);
}
