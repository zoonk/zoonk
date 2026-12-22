import { type Kinds, type Shape, comparable, shapeOf } from "./messages.ts";

/** Every package with translation catalogs, in the order a recommended fix prefers. */
export const PACKAGES = [
  "main",
  "brands",
  "brand-prices",
  "learner-web",
  "learn",
  "player",
  "sites",
  "api",
  "apple",
  "android",
] as const;

export type PackageName = (typeof PACKAGES)[number];

const WEB_PACKAGES = new Set<PackageName>([
  "main",
  "sites",
  "brands",
  "brand-prices",
  "learner-web",
  "learn",
  "player",
  "api",
]);

type CatalogMessage = {
  id: string;
  english: string;
  comment: string;
  translations: Partial<Record<string, string>>;
  kinds?: Kinds;
  /** Locales where someone asked Eloqnt to translate it again. */
  retranslate?: readonly string[];
};

export type Catalog = {
  packageName: PackageName;
  name: string;
  locales: readonly string[];
  messages: CatalogMessage[];
};

export type Occurrence<CatalogType extends Catalog = Catalog> = {
  catalog: CatalogType;
  message: CatalogMessage;
  shape: Shape;
  /** The `[sense]` tags its translator comment opens with, one per call site that carries one. */
  senses: string[];
};

export type Group<CatalogType extends Catalog = Catalog> = {
  english: string;
  sense: string;
  occurrences: Occurrence<CatalogType>[];
};

const SENSE = /^\s*\[(?<sense>[a-z][a-z0-9-]*)\]/u;
const RAW = "\u{E003}";

/**
 * A comment line opening with `[sense]`, such as `[mission] The Practice mission's name`, marks a place where the same
 * English needs other words. Apple joins the comments of every call site of one key, one per line.
 */
function sensesOf(comment: string) {
  const lines = comment.split("\n").filter((line) => line.trim());
  return [...new Set(lines.map((line) => SENSE.exec(line)?.groups?.sense ?? ""))];
}

/** A message whose English isn't ICU, such as native plain text with a quote before a brace, matches by its text alone. */
function plainShape(english: string): Shape {
  return {
    counts: [],
    exact: new Set(),
    key: `${RAW}${english.trim()}`,
    names: [],
    numbers: new Set(),
    selectors: [],
    sourceExact: new Set(),
    tags: [],
    words: english.trim().split(/\s+/u).length,
  };
}

export function isWeb(occurrence: Occurrence) {
  return WEB_PACKAGES.has(occurrence.catalog.packageName);
}

export function occurrencesOf<CatalogType extends Catalog>(catalogs: CatalogType[]) {
  return catalogs.flatMap((catalog) =>
    catalog.messages.flatMap((message): Occurrence<CatalogType>[] => {
      if (!message.english.trim()) {
        return [];
      }

      const shape =
        shapeOf({ english: message.english, kinds: message.kinds }) ?? plainShape(message.english);

      return [{ catalog, message, senses: sensesOf(message.comment), shape }];
    }),
  );
}

/** The sense an occurrence belongs to; one carrying two is reported by the check and grouped by its first. */
function senseOf(occurrence: Occurrence) {
  return occurrence.senses[0] ?? "";
}

export function groupsOf<CatalogType extends Catalog>(catalogs: CatalogType[]) {
  const occurrences = occurrencesOf(catalogs);

  const byIdentity = Map.groupBy(
    occurrences,
    (occurrence) => `${occurrence.shape.key}\u{0}${senseOf(occurrence)}`,
  );

  return [...byIdentity.values()].map((members): Group<CatalogType> => ({
    english: members[0]?.message.english ?? "",
    occurrences: members,
    sense: members[0] ? senseOf(members[0]) : "",
  }));
}

export function hasTranslation(occurrence: Occurrence, locale: string) {
  return Boolean(occurrence.message.translations[locale]?.trim());
}

/** What a learner reads in `locale`, comparable across copies of one string. */
export function wordingOf({
  occurrence,
  locale,
  keepAddedExact = false,
}: {
  occurrence: Occurrence;
  locale: string;
  keepAddedExact?: boolean;
}) {
  const translation = occurrence.message.translations[locale] ?? "";

  return (
    comparable({ keepAddedExact, locale, shape: occurrence.shape, translation }) ??
    `${RAW}${translation.trim()}`
  );
}

export function addressOf(occurrence: Occurrence) {
  const { packageName, name } = occurrence.catalog;

  return packageName === "apple" || packageName === "android"
    ? `${packageName}/${name}/${occurrence.message.id}`
    : `${packageName}/${occurrence.message.id}`;
}
