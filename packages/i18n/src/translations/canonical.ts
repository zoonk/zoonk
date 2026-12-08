import { type MessageFormatElement, TYPE } from "@formatjs/icu-messageformat-parser";
import { isBranching } from "./elements.ts";

function isElementList(value: unknown): value is MessageFormatElement[] {
  return (
    Array.isArray(value) &&
    value.every((item) => item && typeof item === "object" && "type" in item)
  );
}

/** "a" then "b" reads as "ab", however a parser or a codec split the text. */
function mergeLiterals(elements: MessageFormatElement[]) {
  const merged: MessageFormatElement[] = [];

  for (const element of elements) {
    const last = merged.at(-1);

    if (last?.type === TYPE.literal && element.type === TYPE.literal) {
      merged[merged.length - 1] = { type: TYPE.literal, value: last.value + element.value };
    } else {
      merged.push(element);
    }
  }

  return merged;
}

/** One text per message structure: options in key order, text runs merged, source positions left out. */
export function canonicalText(elements: MessageFormatElement[]) {
  return JSON.stringify(elements, (key, value: unknown) => {
    if (key === "location") {
      return;
    }

    if (key === "options" && value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).toSorted(([first], [second]) => first.localeCompare(second)),
      );
    }

    return isElementList(value) ? mergeLiterals(value) : value;
  });
}

/**
 * Apple and Android store a plural as the whole message, so "Diese Woche {count, plural, …} gelernt" reads the same
 * as each branch holding "Diese Woche … gelernt". A message with one plural or select at its top is read that way.
 */
export function distributed(elements: MessageFormatElement[]): MessageFormatElement[] {
  const branching = elements.filter((element) => isBranching(element));
  const [only] = branching;

  if (branching.length !== 1 || !only || !isBranching(only)) {
    return elements;
  }

  const index = elements.indexOf(only);
  const before = elements.slice(0, index);
  const after = elements.slice(index + 1);

  const options = Object.fromEntries(
    Object.entries(only.options).map(([key, option]) => [
      key,
      { ...option, value: [...before, ...option.value, ...after] },
    ]),
  );

  return [{ ...only, options }];
}
