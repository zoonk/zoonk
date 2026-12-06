import { type PluralElement, TYPE } from "@formatjs/icu-messageformat-parser";
import { parseMessage, walk } from "./elements.ts";
import { type Occurrence, isWeb } from "./groups.ts";
import { type Shape, comparable, shapeOf } from "./messages.ts";
import { rewrite } from "./rewrite.ts";

/**
 * A native string that Apple or Android shows for one branch of a web plural, chosen in code: "Opens tomorrow" for
 * a count of 1 where the web says `{count, plural, one {Opens tomorrow} other {Opens in # days}}`.
 */
export type BranchCopy<Item extends Occurrence = Occurrence> = {
  native: Item;
  web: Item;
  /** The number the app shows this string for: 1 for `one`, 2 for `other`, `k` for `=k`. */
  count: number;
  /** The branch's English as a message of its own. */
  shape: Shape;
};

const COUNT_OF_BRANCH: Partial<Record<string, number>> = { one: 1, other: 2, zero: 0 };

function countOfBranch(key: string) {
  return key.startsWith("=") ? Number(key.slice(1)) : COUNT_OF_BRANCH[key];
}

function topPlural(message: string) {
  const elements = parseMessage(message);
  const plurals = elements?.filter((element) => element.type === TYPE.plural) ?? [];
  const [plural] = plurals;
  return plurals.length === 1 && plural?.type === TYPE.plural ? plural : undefined;
}

function hasPound(plural: PluralElement, key: string) {
  const found = { value: false };

  walk(plural.options[key]?.value ?? [], (element) => {
    found.value ||= element.type === TYPE.pound;
  });

  return found.value;
}

/**
 * The message a learner reads when a plural takes the branch `key`. The English branch has to leave the count out to
 * stand for a native string; a translation's branch that shows it reads with the number written as the locale writes
 * it, as the web shows it at that count.
 */
function branchMessage({
  message,
  key,
  shown,
}: {
  message: string;
  key: string;
  shown?: { count: number; locale: string };
}) {
  const plural = topPlural(message);
  const option = plural?.options[key];

  if (!plural?.location || !option?.location || (!shown && hasPound(plural, key))) {
    return;
  }

  const start = option.location.start.offset + 1;
  const end = option.location.end.offset - 1;
  const number = shown ? new Intl.NumberFormat(shown.locale).format(shown.count) : "";
  const pounds: number[] = [];

  walk(option.value, (element) => {
    if (element.type === TYPE.pound && element.location) {
      pounds.push(element.location.start.offset);
    }
  });

  const inner = pounds
    .toSorted((first, second) => second - first)
    .reduce(
      (text, at) => `${text.slice(0, at - start)}${number}${text.slice(at - start + 1)}`,
      message.slice(start, end),
    );

  return `${message.slice(0, plural.location.start.offset)}${inner}${message.slice(plural.location.end.offset)}`;
}

/** The branch a locale shows for `count`: an exact branch first, then the locale's plural category. */
function branchFor({ message, count, locale }: { message: string; count: number; locale: string }) {
  const plural = topPlural(message);

  if (!plural) {
    return;
  }

  const exact = `=${count}`;
  const category = new Intl.PluralRules(locale, { type: plural.pluralType }).select(count);
  const key = [exact, category, "other"].find((candidate) => plural.options[candidate]);
  return key ? branchMessage({ key, message, shown: { count, locale } }) : undefined;
}

function webBranches<Item extends Occurrence>(occurrences: Item[]) {
  return occurrences
    .filter((occurrence) => isWeb(occurrence))
    .flatMap((web) => {
      const plural = topPlural(web.message.english);

      return Object.keys(plural?.options ?? {}).flatMap((key) => {
        const english = branchMessage({ key, message: web.message.english });
        const count = countOfBranch(key);
        const shape = english === undefined ? undefined : shapeOf({ english });
        return shape && count !== undefined ? [{ count, key, shape, web }] : [];
      });
    });
}

const BRANCH_PREFERENCE = ["other", "one", "zero"];

function preference(key: string) {
  const index = BRANCH_PREFERENCE.indexOf(key);
  return index === -1 ? BRANCH_PREFERENCE.length : index;
}

/**
 * A native string matches one branch of one web plural. When its English is several branches of that plural (`=0`
 * and `other` both "{} points"), the plural category's branch stands for it; when it's two categories (`one` and `other` alike), only the code that
 * picks it knows which, and when it's a branch of two web messages,
 * it stands for neither, since they can read differently. One the web also shows as a string of its own ("Today")
 * is that string's copy instead.
 */
export function branchCopiesOf<Item extends Occurrence>(occurrences: Item[]): BranchCopy<Item>[] {
  const branches = Map.groupBy(webBranches(occurrences), (branch) => branch.shape.key);

  const webEnglish = new Set(
    occurrences.filter((occurrence) => isWeb(occurrence)).map(({ shape }) => shape.key),
  );

  return occurrences
    .filter(
      (occurrence) =>
        !isWeb(occurrence) &&
        occurrence.shape.selectors.length === 0 &&
        !webEnglish.has(occurrence.shape.key),
    )
    .flatMap((native) => {
      const matches = branches.get(native.shape.key) ?? [];
      const messages = new Set(matches.map((match) => match.web.shape.key));

      const [best] = matches.toSorted(
        (first, second) => preference(first.key) - preference(second.key),
      );

      const categories = new Set(
        matches.map((match) => match.key).filter((key) => !key.startsWith("=")),
      );

      return messages.size === 1 && categories.size <= 1 && best ? [{ ...best, native }] : [];
    });
}

/** The web branch's translation in `locale`, written for the native copy. */
export function branchTranslation({ copy, locale }: { copy: BranchCopy; locale: string }) {
  const translation = copy.web.message.translations[locale];

  const branch = translation
    ? branchFor({ count: copy.count, locale, message: translation })
    : undefined;

  return branch === undefined
    ? undefined
    : rewrite({ from: copy.shape, storesExact: false, to: copy.native.shape, translation: branch });
}

export function readsLikeBranch({ copy, locale }: { copy: BranchCopy; locale: string }) {
  const expected = branchTranslation({ copy, locale });
  const actual = copy.native.message.translations[locale];

  if (expected === undefined || !actual?.trim()) {
    return true;
  }

  const shape = copy.native.shape;

  return (
    comparable({ locale, shape, translation: actual }) ===
    comparable({ locale, shape, translation: expected })
  );
}

/** Copies the web plural's branch into each native copy of it that reads differently and `isWanted` asks for. */
export function branchSpreads<Item extends Occurrence>({
  copies,
  isWanted,
}: {
  copies: BranchCopy<Item>[];
  isWanted: (copy: BranchCopy<Item>, locale: string) => boolean;
}) {
  return copies.flatMap((copy) =>
    copy.native.catalog.locales.flatMap((locale) => {
      const translation = branchTranslation({ copy, locale });
      const current = copy.native.message.translations[locale]?.trim();
      const isSame = Boolean(current) && readsLikeBranch({ copy, locale });

      return translation === undefined || isSame || !isWanted(copy, locale)
        ? []
        : [{ locale, occurrence: copy.native, translation }];
    }),
  );
}
