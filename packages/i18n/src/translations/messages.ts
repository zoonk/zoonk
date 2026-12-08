import {
  type MessageFormatElement,
  type PluralElement,
  type SelectElement,
  TYPE,
} from "@formatjs/icu-messageformat-parser";
import { canonicalText, distributed } from "./canonical.ts";
import {
  branchesOf,
  isBranching,
  isNamed,
  isPlainNumber,
  parseMessage,
  selectorsOf,
  walk,
} from "./elements.ts";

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
  /** Every exact plural branch the English source writes, redundant ones included, which a web translation must keep. */
  sourceExact: Set<string>;
  /** Each tag the English writes, with the argument it wraps when it wraps exactly one (`#` for a plural's count). */
  tags: { name: string; wraps?: string }[];
  /** Arguments the English formats as `{name, number}`, which reads like a native `%d` and the same as `{name}`. */
  numbers: Set<string>;
  words: number;
};

const NAME = "\u{E000}";
const SELECTOR = "\u{E001}";
const END = "\u{E002}";
const SPACES = /[\u00A0\u202F]/gu;
const INTEGER_KINDS = new Set(["d", "i", "u"]);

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
  const positions = new Map(
    selectorsOf(elements).map((selector, index) => [selector, index] as const),
  );

  /** A translation can reorder two plurals, so each is matched by its argument's name, as its English names it. */
  function selectorIndex(element: PluralElement | SelectElement) {
    const byName = tokens.selectors.indexOf(element.value);
    return byName === -1 ? (positions.get(element) ?? -1) : byName;
  }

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
      const index = selectorIndex(element);
      const inner = element.type === TYPE.plural ? tokens.counts[index] : count;

      const options = Object.fromEntries(
        Object.entries(element.options).map(([key, option]) => [
          key,
          { value: renameAll(option.value, inner) },
        ]),
      );

      return { ...element, options, value: token(SELECTOR, index) };
    }

    return element;
  }

  /** A tag only styles its text, so its words read as if it weren't there. */
  function renameAll(list: MessageFormatElement[], count?: string): MessageFormatElement[] {
    return list.flatMap((element) =>
      element.type === TYPE.tag ? renameAll(element.children, count) : [rename(element, count)],
    );
  }

  return renameAll(elements);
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

function wrapped(element: MessageFormatElement | undefined) {
  if (element?.type === TYPE.pound) {
    return "#";
  }

  return element && isNamed(element) && "value" in element ? element.value : undefined;
}

function tagsOf(elements: MessageFormatElement[]) {
  const tags: Shape["tags"] = [];

  walk(elements, (element) => {
    if (element.type !== TYPE.tag) {
      return;
    }

    const [only, ...rest] = element.children;
    tags.push({ name: element.value, wraps: rest.length === 0 ? wrapped(only) : undefined });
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
  const key = canonicalText(distributed(tokenize({ elements, tokens })));

  return {
    counts,
    exact: exactBranches(elements),
    key,
    names,
    numbers: plainNumbers(elements),
    selectors: tokens.selectors,
    sourceExact: exactBranches(parsed),
    tags: tagsOf(parsed),
    words: key.split(/\s+/u).length,
  } satisfies Shape;
}

function hasArgument(elements: MessageFormatElement[]) {
  const found = { value: false };

  walk(elements, (element) => {
    found.value ||= element.type === TYPE.pound || isNamed(element);
  });

  return found.value;
}

/**
 * What a catalog that can't store `=1` shows for the category 1 falls in: the `=1` wording when it shows an argument
 * ("Edite a linha {lines}") or the translation writes no branch for that category, else the category's own wording
 * when it shows the number, else `other`'s.
 */
function wordingForOne({
  plural,
  key,
  branchFor,
}: {
  plural: PluralElement;
  key: string;
  branchFor: (key: string) => MessageFormatElement[];
}): MessageFormatElement[] {
  if (hasArgument(branchFor(MAIN_OF_ONE)) || !plural.options[key]) {
    return branchFor(MAIN_OF_ONE);
  }

  return plural.options[key] && hasPound(branchFor(key)) ? branchFor(key) : branchFor("other");
}

/** The number a plural's `one` exists for. */
export const MAIN_OF_ONE = "=1";

function hasPound(elements: MessageFormatElement[]) {
  const found = { value: false };

  walk(elements, (element) => {
    found.value ||= element.type === TYPE.pound;
  });

  return found.value;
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
    const rules = new Intl.PluralRules(locale, { type: element.pluralType });
    const branchFor = (key: string) => recurse(element.options[key]?.value ?? fallback);

    /** An exact branch that reads like the category its number falls in adds nothing. */
    const isRedundant = (key: string) =>
      canonicalText(branchFor(key)) ===
      canonicalText(branchFor(rules.select(Number(key.slice(1)))));

    const kept = [...categoriesOf({ locale, type: element.pluralType }), ...exact].filter(
      (key) => !key.startsWith("=") || (element.options[key] && !isRedundant(key)),
    );

    /**
     * A catalog that can't store a dropped exact branch shows its category instead. When `=1` is dropped, the `one`
     * wording was written for the category's other numbers (French 0), so where it leaves the number out it reads as
     * `other`, as a copy into Apple or Android writes it.
     */
    const dropped = Object.keys(element.options).filter(
      (key) => key.startsWith("=") && !kept.includes(key),
    );

    const oneFallsIn = rules.select(1);

    const categoryOfOne =
      dropped.includes(MAIN_OF_ONE) && oneFallsIn !== "other" ? oneFallsIn : undefined;

    const wordingOf = (key: string) =>
      key === categoryOfOne ? wordingForOne({ branchFor, key, plural: element }) : branchFor(key);

    const options = Object.fromEntries(kept.map((key) => [key, { value: wordingOf(key) }]));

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
    effectiveBranches({ elements: distributed(tokenize({ elements, tokens })), exact, locale }),
  );
}
