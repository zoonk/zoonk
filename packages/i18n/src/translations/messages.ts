import {
  type MessageFormatElement,
  type PluralElement,
  type SelectElement,
  TYPE,
} from "@formatjs/icu-messageformat-parser";
import { canonicalText, distributed } from "./canonical.ts";
import {
  isBranching,
  isNamed,
  isPlainNumber,
  parseMessage,
  selectorsOf,
  walk,
} from "./elements.ts";

type Tag = { name: string; words: string; shown?: number };

export type Shape = {
  /** The English with arguments, counts and selectors replaced by their positions, equal on every platform's copy. */
  key: string;
  /**
   * What the English shows, in order of first appearance: an argument's name, or a plural's `#` as `poundOf` names it.
   * Apple and Android show a count as an ordinary argument, often text the app already formatted, so only its position
   * says it's the web's `#`.
   */
  names: string[];
  /** Each plural's and select's argument, in order. */
  selectors: string[];
  /** Every exact plural branch the English writes, such as `=0`, which its translations must keep. */
  sourceExact: Set<string>;
  /** Each tag the English writes: the words it styles, and which of `names` they are when they're only that. */
  tags: Tag[];
  /** Arguments the English formats as `{name, number}`, which reads like a native `%d` and the same as `{name}`. */
  numbers: Set<string>;
};

const NAME = "\u{E000}";
const SELECTOR = "\u{E001}";
const END = "\u{E002}";
const SHOWN = new RegExp(`^${NAME}(\\d+)${END}$`, "u");
const SPACES = /[\u00A0\u202F]/gu;

/** The name a plural's `#` has among what a message shows, by the plural's position. */
export function poundOf(selector: number) {
  return `#${selector}`;
}

type Tokens = Pick<Shape, "names" | "selectors">;

function token(prefix: string, index: number) {
  return `${prefix}${index}${END}`;
}

/** A tag only styles its text, so its words read as if it weren't there. */
function withoutTags(elements: MessageFormatElement[]): MessageFormatElement[] {
  return elements.flatMap((element) => {
    if (element.type === TYPE.tag) {
      return withoutTags(element.children);
    }

    if (!isBranching(element)) {
      return [element];
    }

    const options = Object.fromEntries(
      Object.entries(element.options).map(([key, option]) => [
        key,
        { ...option, value: withoutTags(option.value) },
      ]),
    );

    return [{ ...element, options }];
  });
}

/** What a message reads as on every platform, before its names are compared. */
function flattened(elements: MessageFormatElement[]) {
  return distributed(withoutTags(elements));
}

/** Renames what a message shows and its selectors to position tokens, so copies compare equal. */
function tokenize({
  elements,
  tokens,
}: {
  elements: MessageFormatElement[];
  tokens: Tokens;
}): MessageFormatElement[] {
  const positions = new Map(
    selectorsOf(elements).map((selector, index) => [selector, index] as const),
  );

  /** A translation can reorder two plurals, so each is matched by its argument's name, as its English names it. */
  function selectorIndex(element: PluralElement | SelectElement) {
    const byName = tokens.selectors.indexOf(element.value);
    return byName === -1 ? (positions.get(element) ?? -1) : byName;
  }

  function rename(element: MessageFormatElement, plural: number): MessageFormatElement {
    if (element.type === TYPE.pound) {
      const index = tokens.names.indexOf(poundOf(plural));
      return index === -1 ? element : { type: TYPE.argument, value: token(NAME, index) };
    }

    if (isNamed(element)) {
      const index = tokens.names.indexOf(element.value);
      const value = index === -1 ? element.value : token(NAME, index);
      return isPlainNumber(element) ? { type: TYPE.argument, value } : { ...element, value };
    }

    if (element.type === TYPE.tag) {
      return { ...element, children: element.children.map((item) => rename(item, plural)) };
    }

    if (isBranching(element)) {
      const index = selectorIndex(element);
      const inner = element.type === TYPE.plural ? index : plural;

      const options = Object.fromEntries(
        Object.entries(element.options).map(([key, option]) => [
          key,
          { value: option.value.map((item) => rename(item, inner)) },
        ]),
      );

      return { ...element, options, value: token(SELECTOR, index) };
    }

    return element;
  }

  return elements.map((element) => rename(element, -1));
}

function namesOf({
  elements,
  selectors,
}: {
  elements: MessageFormatElement[];
  selectors: string[];
}) {
  const names = new Set<string>();

  walk(elements, (element, plural) => {
    if (element.type === TYPE.pound && plural) {
      names.add(poundOf(selectors.indexOf(plural.value)));
    } else if (isNamed(element)) {
      names.add(element.value);
    }
  });

  return [...names];
}

function exactBranches(elements: MessageFormatElement[]) {
  return new Set(
    selectorsOf(elements).flatMap((selector) =>
      selector.type === TYPE.plural
        ? Object.keys(selector.options).filter((key) => key.startsWith("="))
        : [],
    ),
  );
}

/**
 * An English exact branch that reads like the category its number falls in, such as `=0 {# lessons}` beside
 * `other {# lessons}`, says nothing a native plural can't, so it doesn't make the string another one.
 */
function withoutRedundantExact(elements: MessageFormatElement[]): MessageFormatElement[] {
  const rules = new Intl.PluralRules("en");

  return elements.map((element) => {
    if (!isBranching(element)) {
      return element;
    }

    const options = Object.fromEntries(
      Object.entries(element.options).flatMap(([key, option]) => {
        const value = withoutRedundantExact(option.value);
        const isExact = element.type === TYPE.plural && key.startsWith("=");

        const twin = isExact
          ? element.options[rules.select(Number(key.slice(1)))]?.value
          : undefined;

        const isRedundant =
          twin !== undefined && canonicalText(withoutRedundantExact(twin)) === canonicalText(value);

        return isRedundant ? [] : [[key, { ...option, value }]];
      }),
    );

    return { ...element, options };
  });
}

/** The tags of a message whose names are position tokens, so two copies' tags around the same words match. */
function tagsOf(elements: MessageFormatElement[]) {
  const tags: Tag[] = [];

  walk(elements, (element) => {
    if (element.type !== TYPE.tag) {
      return;
    }

    const words = withoutTags(element.children);
    const [only, ...rest] = words;
    const position = only && isNamed(only) && "value" in only && SHOWN.exec(only.value);

    tags.push({
      name: element.value,
      shown: position && rest.length === 0 ? Number(position[1]) : undefined,
      words: canonicalText(words),
    });
  });

  return tags;
}

function plainNumbers(elements: MessageFormatElement[]) {
  const numbers = new Set<string>();

  walk(elements, (element) => {
    if (isPlainNumber(element) && "value" in element) {
      numbers.add(element.value);
    }
  });

  return numbers;
}

/** Reads an English source message's shape, or undefined when it doesn't parse as ICU. */
export function shapeOf({ english }: { english: string }) {
  const normalized = english.normalize("NFC").replaceAll(SPACES, " ").trim();
  const parsed = normalized ? parseMessage(normalized) : undefined;

  if (!parsed) {
    return;
  }

  const elements = flattened(withoutRedundantExact(parsed));
  const selectors = selectorsOf(elements).map((selector) => selector.value);
  const names = namesOf({ elements, selectors });

  return {
    key: canonicalText(tokenize({ elements, tokens: { names, selectors } })),
    names,
    numbers: plainNumbers(elements),
    selectors,
    sourceExact: exactBranches(parsed),
    tags: tagsOf(tokenize({ elements: parsed, tokens: { names, selectors } })),
  } satisfies Shape;
}

function categoriesOf({ locale, type }: { locale: string; type: Intl.PluralRulesOptions["type"] }) {
  return new Intl.PluralRules(locale, { type }).resolvedOptions().pluralCategories;
}

/**
 * Keeps the branches a reader of this locale can see: every plural category the locale uses, falling back to `other`
 * as ICU does, and the exact branches that read differently from the category their number falls in.
 */
function effectiveBranches({
  elements,
  locale,
}: {
  elements: MessageFormatElement[];
  locale: string;
}): MessageFormatElement[] {
  return elements.map((element) => {
    if (!isBranching(element)) {
      return element;
    }

    const recurse = (value: MessageFormatElement[]) =>
      effectiveBranches({ elements: value, locale });

    if (element.type === TYPE.select) {
      const options = Object.fromEntries(
        Object.entries(element.options).map(([key, option]) => [
          key,
          { value: recurse(option.value) },
        ]),
      );

      return { ...element, options };
    }

    const fallback = element.options.other?.value ?? [];
    const rules = new Intl.PluralRules(locale, { type: element.pluralType });
    const branchFor = (key: string) => recurse(element.options[key]?.value ?? fallback);

    const exact = Object.keys(element.options).filter(
      (key) =>
        key.startsWith("=") &&
        canonicalText(branchFor(key)) !==
          canonicalText(branchFor(rules.select(Number(key.slice(1))))),
    );

    const options = Object.fromEntries(
      [...categoriesOf({ locale, type: element.pluralType }), ...exact].map((key) => [
        key,
        { value: branchFor(key) },
      ]),
    );

    return { ...element, options };
  });
}

/**
 * The text a translation shows in `locale`, with this copy's argument names replaced by positions, so two copies'
 * translations compare equal when a learner reads the same words. Undefined when it doesn't parse.
 */
export function comparable({
  translation,
  shape,
  locale,
}: {
  translation: string;
  shape: Shape;
  locale: string;
}) {
  const elements = parseMessage(translation.normalize("NFC").trim());

  if (!elements) {
    return;
  }

  return canonicalText(
    effectiveBranches({
      elements: tokenize({ elements: flattened(elements), tokens: shape }),
      locale,
    }),
  );
}
