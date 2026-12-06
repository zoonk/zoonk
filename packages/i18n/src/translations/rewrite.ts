import {
  type MessageFormatElement,
  type PluralElement,
  TYPE,
} from "@formatjs/icu-messageformat-parser";
import {
  type Shape,
  isBranching,
  isNamed,
  isPlainNumber,
  parseMessage,
  selectorsOf,
  walk,
} from "./messages.ts";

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

/** A plain argument and an unstyled number read alike, so each copy keeps the form its own English uses. */
function namedEdit({
  message,
  element,
  name,
  to,
}: {
  message: string;
  element: MessageFormatElement;
  name: string;
  to: Shape;
}): Edit[] {
  const { location } = element;
  const isPlain = element.type === TYPE.argument;
  const wantsNumber = to.numbers.has(name);

  if (location && (isPlain || isPlainNumber(element)) && isPlain === wantsNumber) {
    const text = wantsNumber ? `{${name}, number}` : `{${name}}`;
    return [{ end: location.end.offset, start: location.start.offset, text }];
  }

  return nameEdit({ element, message, name });
}

/** Removes the exact plural branches `keep` lacks, for a catalog that can't store them. */
function withoutExact({ message, keep }: { message: string; keep: Set<string> }) {
  const elements = parseMessage(message);

  if (!elements) {
    return message;
  }

  const edits: Edit[] = [];

  function visit(list: MessageFormatElement[]) {
    for (const element of list.filter((item) => isBranching(item))) {
      for (const [key, option] of Object.entries(element.options)) {
        const removed = element.type === TYPE.plural && key.startsWith("=") && !keep.has(key);

        if (removed && option.location) {
          const start = message.lastIndexOf(key, option.location.start.offset);
          const end = option.location.end.offset;
          const trailing = /^\s*/u.exec(message.slice(end))?.[0].length ?? 0;
          edits.push({ end: end + trailing, start, text: "" });
        } else {
          visit(option.value);
        }
      }
    }
  }

  visit(elements);
  return applyEdits({ edits, text: message });
}

function applyEdits({ edits, text }: { edits: Edit[]; text: string }) {
  return edits
    .toSorted((first, second) => second.start - first.start)
    .reduce(
      (result, edit) => `${result.slice(0, edit.start)}${edit.text}${result.slice(edit.end)}`,
      text,
    );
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
  storesExact = true,
}: {
  translation: string;
  from: Shape;
  to: Shape;
  /** False for Apple and Android, whose catalogs can't store a plural branch for one number. */
  storesExact?: boolean;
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
      const name = to.names[index] ?? "";
      isValid.value &&= index !== -1;
      edits.push(...namedEdit({ element, message: translation, name, to }));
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

  const renamed = applyEdits({ edits, text: translation });
  return storesExact ? renamed : withoutExact({ keep: new Set(), message: renamed });
}
