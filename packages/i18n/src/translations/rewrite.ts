import {
  type MessageFormatElement,
  type PluralElement,
  TYPE,
} from "@formatjs/icu-messageformat-parser";
import {
  isBranching,
  isNamed,
  isPlainNumber,
  parseMessage,
  selectorsOf,
  walk,
} from "./elements.ts";
import { MAIN_OF_ONE, type Shape } from "./messages.ts";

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
function showsCount({ value, counts }: { value: MessageFormatElement[]; counts: Set<string> }) {
  const found = { value: false };

  walk(value, (element) => {
    found.value ||=
      element.type === TYPE.pound || (element.type === TYPE.argument && counts.has(element.value));
  });

  return found.value;
}

/**
 * Removes every exact plural branch, for a catalog that can't store them. When `=1` is removed and the category 1
 * falls in leaves the number out ("didn't come up" once `=1` says "once"), that category takes the `other` wording
 * instead, which reads right for every number in it.
 */
function withoutExact({
  message,
  locale,
  counts,
}: {
  message: string;
  locale?: string;
  counts: Set<string>;
}) {
  const elements = parseMessage(message);

  if (!elements) {
    return message;
  }

  const edits: Edit[] = [];

  function replaceWithOther(plural: PluralElement, keys: string[]) {
    const rules = locale ? new Intl.PluralRules(locale, { type: plural.pluralType }) : undefined;
    const other = plural.options.other?.location;

    const categories = new Set(
      keys.filter((key) => key === MAIN_OF_ONE).map((key) => rules?.select(Number(key.slice(1)))),
    );

    for (const category of [...categories].filter((key) => key && key !== "other")) {
      const option = category ? plural.options[category] : undefined;

      if (other && option?.location && !showsCount({ counts, value: option.value })) {
        const text = message.slice(other.start.offset, other.end.offset);
        edits.push({ end: option.location.end.offset, start: option.location.start.offset, text });
      }
    }
  }

  function visit(list: MessageFormatElement[]) {
    for (const element of list.filter((item) => isBranching(item))) {
      const exact = Object.keys(element.options).filter((key) => key.startsWith("="));

      if (element.type === TYPE.plural && exact.length > 0) {
        replaceWithOther(element, exact);
      }

      for (const [key, option] of Object.entries(element.options)) {
        const removed = element.type === TYPE.plural && key.startsWith("=");

        if (removed && option.location) {
          const start = message.lastIndexOf(key, option.location.start.offset);
          const end = option.location.end.offset;
          const trailing = /^\s*/u.exec(message.slice(end))?.[0].length ?? 0;
          edits.push({ end: end + trailing, start, text: "" });
        } else if (!removed) {
          visit(option.value);
        }
      }
    }
  }

  visit(elements);
  return applyEdits({ edits, text: message });
}

/** Adds each exact branch in `keys` a plural lacks, reading as the branch the locale shows for that number. */
function withExact({
  message,
  keys,
  locale,
}: {
  message: string;
  keys: Set<string>;
  locale: string;
}) {
  const elements = parseMessage(message);

  if (!elements || keys.size === 0) {
    return message;
  }

  const edits: Edit[] = [];

  walk(elements, (element) => {
    const [first] = element.type === TYPE.plural ? Object.entries(element.options) : [];

    if (element.type !== TYPE.plural || !first?.[1].location) {
      return;
    }

    const rules = new Intl.PluralRules(locale, { type: element.pluralType });
    const at = message.lastIndexOf(first[0], first[1].location.start.offset);

    for (const key of [...keys].filter((candidate) => !element.options[candidate])) {
      const shown = element.options[rules.select(Number(key.slice(1)))] ?? element.options.other;
      const location = shown?.location;

      if (location) {
        const inner = message.slice(location.start.offset + 1, location.end.offset - 1);
        edits.push({ end: at, start: at, text: `${key} {${inner}} ` });
      }
    }
  });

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
  locale,
}: {
  translation: string;
  from: Shape;
  to: Shape;
  /** False for Apple and Android, whose catalogs can't store a plural branch for one number. */
  storesExact?: boolean;
  /** Where the translation goes; a web catalog's exact branches then read as that locale shows their number. */
  locale?: string;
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

  if (!storesExact) {
    const counts = new Set(to.counts.filter((count) => count !== undefined));
    return withoutExact({ counts, locale, message: renamed });
  }

  return locale ? withExact({ keys: to.sourceExact, locale, message: renamed }) : renamed;
}
