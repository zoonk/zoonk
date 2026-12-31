import {
  type MessageFormatElement,
  type PluralElement,
  TYPE,
} from "@formatjs/icu-messageformat-parser";
import { type Edit, applyEdits } from "./edits.ts";
import {
  isBranching,
  isNamed,
  isPlainNumber,
  parseMessage,
  selectorsOf,
  walk,
} from "./elements.ts";
import { type Shape, poundOf } from "./messages.ts";
import { withTagsOf } from "./tags.ts";

/** The number a plural's `one` exists for. */
const MAIN_OF_ONE = "=1";

function replaced({ element, text }: { element: MessageFormatElement; text: string }): Edit[] {
  const { location } = element;
  return location ? [{ end: location.end.offset, start: location.start.offset, text }] : [];
}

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
  const isPlain = element.type === TYPE.argument;
  const wantsNumber = to.numbers.has(name);

  if ((isPlain || isPlainNumber(element)) && isPlain === wantsNumber) {
    return replaced({ element, text: wantsNumber ? `{${name}, number}` : `{${name}}` });
  }

  return nameEdit({ element, message, name });
}

function sliceOf({
  message,
  location,
}: {
  message: string;
  location: { start: { offset: number }; end: { offset: number } };
}) {
  return message.slice(location.start.offset, location.end.offset);
}

function showsArgument(value: MessageFormatElement[]) {
  const found = { value: false };

  walk(value, (element) => {
    found.value ||= element.type === TYPE.pound || isNamed(element);
  });

  return found.value;
}

function showsPound(value: MessageFormatElement[]) {
  const found = { value: false };

  walk(value, (element) => {
    found.value ||= element.type === TYPE.pound;
  });

  return found.value;
}

/**
 * Removes every exact plural branch, for a catalog that can't store them. The category 1 falls in then takes the
 * `=1` wording when that shows an argument ("Edite a linha {lines}") or the translation writes no branch of its own
 * for it ("Foque nesta matéria"), keeps its own when it shows the number, and otherwise takes `other`'s ("didn't come
 * up" was written for 0 once `=1` said "once").
 */
function withoutExact({ message, locale }: { message: string; locale?: string }) {
  const elements = parseMessage(message);

  if (!elements) {
    return message;
  }

  const edits: Edit[] = [];

  /** What the category 1 falls in shows once `=1` is gone. */
  function keepOne(plural: PluralElement) {
    const exactOne = plural.options[MAIN_OF_ONE];
    const other = plural.options.other?.location;

    if (!locale || !exactOne?.location || !other) {
      return;
    }

    const key = new Intl.PluralRules(locale, { type: plural.pluralType }).select(1);
    const own = plural.options[key];

    if (key === "other") {
      return;
    }

    if (showsArgument(exactOne.value) || !own?.location) {
      const text = sliceOf({ location: exactOne.location, message });

      if (own?.location) {
        edits.push({ end: own.location.end.offset, start: own.location.start.offset, text });
      } else {
        const at = message.lastIndexOf("other", other.start.offset);
        edits.push({ end: at, start: at, text: `${key} ${text} ` });
      }

      return;
    }

    if (own?.location && !showsPound(own.value)) {
      edits.push({
        end: own.location.end.offset,
        start: own.location.start.offset,
        text: sliceOf({ location: other, message }),
      });
    }
  }

  function visit(list: MessageFormatElement[]) {
    for (const element of list.filter((item) => isBranching(item))) {
      const exact = Object.keys(element.options).filter((key) => key.startsWith("="));

      if (element.type === TYPE.plural && exact.length > 0) {
        keepOne(element);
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
  const source = storesExact ? translation : withoutExact({ locale, message: translation });
  const elements = parseMessage(source);

  if (!elements || from.key !== to.key) {
    return;
  }

  const selectors = selectorsOf(elements);
  const edits: Edit[] = [];

  /** A translation can reorder two plurals, so each is matched by the argument name its English gives it. */
  const selectorIndex = (selector: { value: string }) => from.selectors.indexOf(selector.value);

  const isValid = {
    value:
      selectors.length === from.selectors.length &&
      selectors.every((selector) => selectorIndex(selector) !== -1),
  };

  function visit(element: MessageFormatElement, plural: PluralElement | undefined) {
    const pound = plural ? poundOf(selectorIndex(plural)) : undefined;

    if (element.type === TYPE.pound || isNamed(element)) {
      const shown = element.type === TYPE.pound ? pound : element.value;
      const name = to.names[from.names.indexOf(shown ?? "")];

      if (name === undefined) {
        isValid.value &&= element.type === TYPE.pound;
      } else if (name.startsWith("#")) {
        isValid.value &&= name === pound;
        edits.push(...replaced({ element, text: "#" }));
      } else if (element.type === TYPE.pound) {
        edits.push(...replaced({ element, text: `{${name}}` }));
      } else {
        edits.push(...namedEdit({ element, message: source, name, to }));
      }

      return;
    }

    if (isBranching(element)) {
      const index = selectorIndex(element);
      const name = to.selectors[index] ?? element.value;
      edits.push(...nameEdit({ element, message: source, name }));
    }
  }

  walk(elements, visit);

  if (!isValid.value) {
    return;
  }

  const renamed = withTagsOf({ from, message: applyEdits({ edits, text: source }), to });

  if (renamed === undefined || !storesExact || !locale) {
    return renamed;
  }

  return withExact({ keys: to.sourceExact, locale, message: renamed });
}
