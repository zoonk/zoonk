import {
  type MessageFormatElement,
  type PluralElement,
  TYPE,
} from "@formatjs/icu-messageformat-parser";
import { type Shape, isBranching, isNamed, parseMessage, selectorsOf, walk } from "./messages.ts";

type Edit = { start: number; end: number; text: string };

function nameEdit({
  message,
  element,
  name,
}: {
  message: string;
  element: MessageFormatElement;
  name: string;
}): Edit[] {
  const { location } = element;
  const value = "value" in element ? element.value : "";

  if (!location || value === name) {
    return [];
  }

  const start = message.indexOf(value, location.start.offset);
  return [{ end: start + value.length, start, text: name }];
}

/**
 * Rewrites a translation of one copy for another copy of the same string: argument and selector names follow the
 * target's English, and a plural's count moves between `#` and a named argument as the target writes it. The
 * translation's own text and formatting stay as they are. Undefined when it doesn't parse or its arguments aren't the
 * English's.
 */
export function rewrite({
  translation,
  from,
  to,
}: {
  translation: string;
  from: Shape;
  to: Shape;
}) {
  const elements = parseMessage(translation);

  if (!elements || from.key !== to.key) {
    return;
  }

  const selectors = selectorsOf(elements);
  const selectorIndex = new Map(selectors.map((selector, index) => [selector, index] as const));
  const edits: Edit[] = [];
  const isValid = { value: selectors.length === from.selectors.length };

  function visit(element: MessageFormatElement, plural: PluralElement | undefined) {
    const pluralIndex = plural ? (selectorIndex.get(plural) ?? -1) : -1;
    const fromCount = from.counts[pluralIndex];
    const toCount = to.counts[pluralIndex];
    const { location } = element;

    if (element.type === TYPE.pound && toCount !== undefined && location) {
      edits.push({ end: location.end.offset, start: location.start.offset, text: `{${toCount}}` });
      return;
    }

    if (element.type === TYPE.argument && fromCount !== undefined && element.value === fromCount) {
      const text = toCount === undefined ? "#" : `{${toCount}}`;

      if (location) {
        edits.push({ end: location.end.offset, start: location.start.offset, text });
      }

      return;
    }

    if (isNamed(element)) {
      const index = from.names.indexOf(element.value);
      isValid.value &&= index !== -1;
      edits.push(...nameEdit({ element, message: translation, name: to.names[index] ?? "" }));
      return;
    }

    if (isBranching(element)) {
      const index = selectorIndex.get(element) ?? -1;
      const name = to.selectors[index] ?? element.value;
      edits.push(...nameEdit({ element, message: translation, name }));
    }
  }

  walk(elements, visit);

  if (!isValid.value) {
    return;
  }

  return edits
    .toSorted((first, second) => second.start - first.start)
    .reduce(
      (text, edit) => `${text.slice(0, edit.start)}${edit.text}${text.slice(edit.end)}`,
      translation,
    );
}
