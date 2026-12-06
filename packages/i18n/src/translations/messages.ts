import {
  type MessageFormatElement,
  type PluralElement,
  type SelectElement,
  TYPE,
  parse,
} from "@formatjs/icu-messageformat-parser";

/** Printf conversions per argument name (`d`, `s`), from Apple's and Android's source strings. */
export type Kinds = Partial<Record<string, string>>;

export type Shape = {
  /** The English with arguments, selectors and counts replaced by their positions, equal on every platform's copy. */
  key: string;
  /** Argument names in order of first appearance, plural counts left out. */
  names: string[];
  /** Each plural's and select's argument, in order. */
  selectors: string[];
  /** Per selector, the argument this copy shows as the plural's count instead of `#`. */
  counts: (string | undefined)[];
  /** Exact plural branches the English itself has, such as `=0`, left out when they read like their category. */
  exact: Set<string>;
  /** Arguments the English formats as `{name, number}`, which reads like a native `%d` and the same as `{name}`. */
  numbers: Set<string>;
  words: number;
};

/** Web catalogs hold ICU, but Apple and Android hold a string without arguments as plain text, where ICU quotes would show. */
const ICU_QUOTE = /'[{}'#]/u;

const NAME = "\u{E000}";
const SELECTOR = "\u{E001}";
const END = "\u{E002}";
const SPACES = /[\u00A0\u202F]/gu;
const INTEGER_KINDS = new Set(["d", "i", "u"]);

export function parseMessage(message: string) {
  if (ICU_QUOTE.test(message)) {
    return null;
  }

  try {
    return parse(message, { captureLocation: true, ignoreTag: true });
  } catch {
    return null;
  }
}

export function isBranching(
  element: MessageFormatElement,
): element is PluralElement | SelectElement {
  return element.type === TYPE.plural || element.type === TYPE.select;
}

/** `{name, number}` without a style formats like an argument does on Apple and Android. */
export function isPlainNumber(element: MessageFormatElement) {
  return element.type === TYPE.number && !element.style;
}

export function isNamed(element: MessageFormatElement) {
  return (
    element.type === TYPE.argument ||
    element.type === TYPE.number ||
    element.type === TYPE.date ||
    element.type === TYPE.time
  );
}

function branchesOf(element: PluralElement | SelectElement) {
  return Object.values(element.options).map((option) => option.value);
}

export function walk(
  elements: MessageFormatElement[],
  visit: (element: MessageFormatElement, plural: PluralElement | undefined) => void,
  plural?: PluralElement,
) {
  for (const element of elements) {
    visit(element, plural);

    if (isBranching(element)) {
      const inner = element.type === TYPE.plural ? element : plural;

      for (const branch of branchesOf(element)) {
        walk(branch, visit, inner);
      }
    }
  }
}

export function selectorsOf(elements: MessageFormatElement[]) {
  const selectors: (PluralElement | SelectElement)[] = [];

  walk(elements, (element) => {
    if (isBranching(element)) {
      selectors.push(element);
    }
  });

  return selectors;
}

/**
 * Apple and Android put a plural's count in its branches as an ordinary integer argument (`{arg1}`) where the web
 * writes `#`. Only a plural whose branches show exactly one integer argument is read that way.
 */
function countOf({ plural, kinds }: { plural: PluralElement; kinds: Kinds }) {
  const integers = new Set<string>();

  walk(branchesOf(plural).flat(), (element) => {
    if (element.type === TYPE.argument && INTEGER_KINDS.has(kinds[element.value]?.at(-1) ?? "")) {
      integers.add(element.value);
    }
  });

  return integers.size === 1 ? [...integers][0] : undefined;
}

type Tokens = { names: string[]; selectors: string[]; counts: (string | undefined)[] };

/** One text per message structure: options in key order, source positions left out. */
function canonicalText(elements: MessageFormatElement[]) {
  return JSON.stringify(elements, (key, value: unknown) => {
    if (key === "location") {
      return;
    }

    if (key === "options" && value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).toSorted(([first], [second]) => first.localeCompare(second)),
      );
    }

    return value;
  });
}

function token(prefix: string, index: number) {
  return `${prefix}${index}${END}`;
}

/** Renames a message's arguments to position tokens and its plurals' counts to `#`, so copies compare equal. */
function tokenize({
  elements,
  tokens,
}: {
  elements: MessageFormatElement[];
  tokens: Tokens;
}): MessageFormatElement[] {
  const selectorIndex = new Map(
    selectorsOf(elements).map((selector, index) => [selector, index] as const),
  );

  function rename(element: MessageFormatElement, count?: string): MessageFormatElement {
    if (element.type === TYPE.argument && count !== undefined && element.value === count) {
      return { type: TYPE.pound };
    }

    if (isNamed(element)) {
      const index = tokens.names.indexOf(element.value);
      const value = index === -1 ? element.value : token(NAME, index);
      return isPlainNumber(element) ? { type: TYPE.argument, value } : { ...element, value };
    }

    if (isBranching(element)) {
      const index = selectorIndex.get(element) ?? -1;
      const inner = element.type === TYPE.plural ? tokens.counts[index] : count;

      const options = Object.fromEntries(
        Object.entries(element.options).map(([key, option]) => [
          key,
          { value: option.value.map((child) => rename(child, inner)) },
        ]),
      );

      return { ...element, options, value: token(SELECTOR, index) };
    }

    return element;
  }

  return elements.map((element) => rename(element));
}

function namesOf({ elements, counts }: { elements: MessageFormatElement[]; counts: Set<string> }) {
  const names: string[] = [];

  walk(elements, (element, plural) => {
    if (!isNamed(element)) {
      return;
    }

    const isCount = plural !== undefined && counts.has(element.value);

    if (!isCount && !names.includes(element.value)) {
      names.push(element.value);
    }
  });

  return names;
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
export function shapeOf({ english, kinds = {} }: { english: string; kinds?: Kinds }) {
  const normalized = english.normalize("NFC").replaceAll(SPACES, " ").trim();
  const parsed = normalized ? parseMessage(normalized) : undefined;

  if (!parsed) {
    return;
  }

  const elements = withoutRedundantExact(parsed);

  const selectors = selectorsOf(elements);

  const counts = selectors.map((selector) =>
    selector.type === TYPE.plural ? countOf({ kinds, plural: selector }) : undefined,
  );

  const countNames = new Set(counts.filter((count) => count !== undefined));
  const names = namesOf({ counts: countNames, elements });
  const tokens = { counts, names, selectors: selectors.map((selector) => selector.value) };
  const key = canonicalText(tokenize({ elements, tokens }));

  return {
    counts,
    exact: exactBranches(elements),
    key,
    names,
    numbers: plainNumbers(elements),
    selectors: tokens.selectors,
    words: key.split(/\s+/u).length,
  } satisfies Shape;
}

function categoriesOf({ locale, type }: { locale: string; type: Intl.PluralRulesOptions["type"] }) {
  return new Intl.PluralRules(locale, { type }).resolvedOptions().pluralCategories;
}

/**
 * Keeps the branches a reader of this locale can see: every plural category the locale uses, falling back to `other`
 * as ICU does, and the exact branches in `exact`. A select keeps its own keys.
 */
function effectiveBranches({
  elements,
  locale,
  exact,
}: {
  elements: MessageFormatElement[];
  locale: string;
  exact: Set<string>;
}): MessageFormatElement[] {
  return elements.map((element) => {
    if (!isBranching(element)) {
      return element;
    }

    const recurse = (value: MessageFormatElement[]) =>
      effectiveBranches({ elements: value, exact, locale });

    if (element.type === TYPE.select) {
      const options = Object.fromEntries(
        Object.entries(element.options)
          .toSorted(([first], [second]) => first.localeCompare(second))
          .map(([key, option]) => [key, { value: recurse(option.value) }]),
      );

      return { ...element, options };
    }

    const fallback = element.options.other?.value ?? [];
    const kept = [...categoriesOf({ locale, type: element.pluralType }), ...exact];

    const options = Object.fromEntries(
      kept
        .filter((key) => !key.startsWith("=") || element.options[key])
        .map((key) => [key, { value: recurse(element.options[key]?.value ?? fallback) }]),
    );

    return { ...element, options };
  });
}

/**
 * The text a translation shows in `locale`, with this copy's argument names replaced by positions, so two copies'
 * translations compare equal when a learner reads the same words. Translator-added exact branches are kept only with
 * `keepAddedExact`, since Apple and Android can't store them. Undefined when it doesn't parse.
 */
export function comparable({
  translation,
  shape,
  locale,
  keepAddedExact = false,
}: {
  translation: string;
  shape: Shape;
  locale: string;
  keepAddedExact?: boolean;
}) {
  const elements = parseMessage(translation.normalize("NFC").trim());

  if (!elements) {
    return;
  }

  const exact = keepAddedExact
    ? new Set([...shape.exact, ...exactBranches(elements)])
    : shape.exact;

  const tokens = { counts: shape.counts, names: shape.names, selectors: shape.selectors };

  return canonicalText(
    effectiveBranches({ elements: tokenize({ elements, tokens }), exact, locale }),
  );
}
