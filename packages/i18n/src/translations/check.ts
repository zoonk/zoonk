import { type BranchCopy, branchCopiesOf, branchTranslation, readsLikeBranch } from "./branches.ts";
import { hasStraightApostrophe } from "./english-copy.ts";
import {
  type Catalog,
  type Group,
  type Occurrence,
  PACKAGES,
  addressOf,
  groupsOf,
  hasTranslation,
  isWeb,
  occurrencesOf,
  wordingOf,
} from "./groups.ts";
import { spacingChanges } from "./spacing.ts";

type Wording = { text: string; occurrences: Occurrence[] };

export type Problem =
  | { kind: "apostrophe"; address: string; english: string }
  | { kind: "gendered-ready"; address: string; locale: string; text: string }
  | { kind: "wordings"; group: Group; locale: string; wordings: Wording[] }
  | { kind: "unmarked"; english: string; senses: string[]; unmarked: Occurrence[] }
  | { kind: "two-senses"; address: string; senses: string[] }
  | { kind: "spacing"; address: string; locale: string; translation: string }
  | { kind: "branch"; copy: BranchCopy; locale: string; expected: string };

/** Senses of one English that read alike everywhere. Not a failure: a split can be right before its words differ. */
export type Notice = { english: string; senses: string[] };

/** The first copy in package order, so a recommended fix is the same wherever the check runs. */
function byPackageOrder(first: Occurrence, second: Occurrence) {
  return (
    PACKAGES.indexOf(first.catalog.packageName) - PACKAGES.indexOf(second.catalog.packageName) ||
    addressOf(first).localeCompare(addressOf(second))
  );
}

function distinctWordings({
  occurrences,
  locale,
  keepAddedExact,
}: {
  occurrences: Occurrence[];
  locale: string;
  keepAddedExact: boolean;
}): Wording[] {
  const translated = occurrences.filter((occurrence) => hasTranslation(occurrence, locale));

  const byText = Map.groupBy(translated, (occurrence) =>
    wordingOf({ keepAddedExact, locale, occurrence }),
  );

  return [...byText.values()]
    .flatMap((members) => {
      const [first, ...rest] = members.toSorted(byPackageOrder);
      return first ? [{ first, rest }] : [];
    })
    .toSorted((one, other) => byPackageOrder(one.first, other.first))
    .map(({ first, rest }) => ({
      occurrences: [first, ...rest],
      text: first.message.translations[locale] ?? "",
    }));
}

/**
 * Apple and Android can't store a plural branch a translator added, such as French `=1`, so copies across platforms
 * are compared on the locale's plural categories, and web copies, which can, are also compared with those branches.
 */
function groupWordings({ group, locale }: { group: Group; locale: string }) {
  const all = distinctWordings({ keepAddedExact: false, locale, occurrences: group.occurrences });

  if (all.length > 1) {
    return all;
  }

  return distinctWordings({
    keepAddedExact: true,
    locale,
    occurrences: group.occurrences.filter((occurrence) => isWeb(occurrence)),
  });
}

function wordingProblems(group: Group): Problem[] {
  const locales = group.occurrences[0]?.catalog.locales ?? [];

  return locales.flatMap((locale): Problem[] => {
    const wordings = groupWordings({ group, locale });
    return wordings.length > 1 ? [{ group, kind: "wordings", locale, wordings }] : [];
  });
}

/** Once one copy of an English names its sense, every copy has to, or a new one would join a sense by accident. */
function unmarkedProblems(occurrences: Occurrence[]): Problem[] {
  const byEnglish = Map.groupBy(occurrences, (occurrence) => occurrence.shape.key);

  return [...byEnglish.values()].flatMap((copies): Problem[] => {
    const senses = [...new Set(copies.flatMap((copy) => copy.senses))].filter(Boolean).toSorted();
    const unmarked = copies.filter((copy) => copy.senses.length === 0 || copy.senses.includes(""));

    if (senses.length === 0 || unmarked.length === 0) {
      return [];
    }

    return [{ english: copies[0]?.message.english ?? "", kind: "unmarked", senses, unmarked }];
  });
}

function runtimeKey(occurrence: Occurrence) {
  return isWeb(occurrence) ? `web/${occurrence.message.id}` : addressOf(occurrence);
}

/** Main shows one wording per id and Apple one per key, so one of them can't serve two senses. */
function twoSenseProblems(occurrences: Occurrence[]): Problem[] {
  const byKey = Map.groupBy(occurrences, (occurrence) => runtimeKey(occurrence));

  return [...byKey].flatMap(([address, copies]): Problem[] => {
    const senses = [...new Set(copies.flatMap((copy) => copy.senses))].toSorted();
    return senses.length > 1 ? [{ address, kind: "two-senses", senses }] : [];
  });
}

function notices(groups: Group[]): Notice[] {
  const byEnglish = Map.groupBy(
    groups.filter((group) => group.sense),
    (group) => group.occurrences[0]?.shape.key ?? "",
  );

  return [...byEnglish.values()].flatMap((senses): Notice[] => {
    const locales = senses[0]?.occurrences[0]?.catalog.locales ?? [];

    const readAlike = locales.every((locale) => {
      const texts = senses.flatMap((group) =>
        group.occurrences
          .filter((occurrence) => hasTranslation(occurrence, locale))
          .map((occurrence) => wordingOf({ locale, occurrence })),
      );

      return new Set(texts).size <= 1;
    });

    return senses.length > 1 && readAlike
      ? [{ english: senses[0]?.english ?? "", senses: senses.map((group) => group.sense) }]
      : [];
  });
}

/** A native string shown for one branch of a web plural reads as that branch does in each locale. */
function branchProblems(occurrences: Occurrence[]): Problem[] {
  return branchCopiesOf(occurrences).flatMap((copy) => {
    const locales = copy.native.catalog.locales;

    return locales.flatMap((locale): Problem[] => {
      const expected = branchTranslation({ copy, locale });

      return expected === undefined || readsLikeBranch({ copy, locale })
        ? []
        : [{ copy, expected, kind: "branch", locale }];
    });
  });
}

const LEARNER_READY =
  /\b(?:you(?:['’]re| are) ready|are you ready|^ready to continue|ready when you are|to be ready)\b/iu;

const GENDERED_READY = {
  it: /\b(?:sei|sarai|sia) (?:pront|preparat)[oa]\b/iu,
  pl: /(?:^|\s)(?:jesteś|będziesz) (?:gotow|przygotowan)[ya]\b/iu,
  pt: /\b(?:^(?:pront|preparad)[oae] para continuar|(?:quando (?:você )?estiver|você (?:estiver|está|estar|ficar)) (?:pront|preparad)[oae])\b/iu,
};

function readinessProblems(copy: Occurrence): Problem[] {
  if (!LEARNER_READY.test(copy.message.english)) {
    return [];
  }

  return Object.entries(GENDERED_READY).flatMap(([locale, pattern]): Problem[] => {
    const text = copy.message.translations[locale];

    return text && pattern.test(text)
      ? [{ address: addressOf(copy), kind: "gendered-ready", locale, text }]
      : [];
  });
}

export function checkCatalogs(catalogs: Catalog[]) {
  const occurrences = occurrencesOf(catalogs);
  const groups = groupsOf(catalogs);

  return {
    groups,
    notices: notices(groups),
    problems: [
      ...occurrences
        .filter(({ message }) => hasStraightApostrophe(message.english))
        .map((copy): Problem => ({
          address: addressOf(copy),
          english: copy.message.english,
          kind: "apostrophe",
        })),
      ...occurrences.flatMap((copy) => readinessProblems(copy)),
      ...twoSenseProblems(occurrences),
      ...unmarkedProblems(occurrences),
      ...groups.flatMap((group) => wordingProblems(group)),
      ...branchProblems(occurrences),
      ...occurrences.flatMap((copy) =>
        spacingChanges(copy).map((change): Problem => ({
          ...change,
          address: addressOf(copy),
          kind: "spacing",
        })),
      ),
    ],
  };
}
