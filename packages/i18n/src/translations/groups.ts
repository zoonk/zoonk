import { readCatalogName } from "../native/native-apps.ts";
import { type Shape, comparable, shapeOf } from "./messages.ts";

/** The web's packages that hold translations, in the order a recommended fix prefers. */
export const WEB_PACKAGES = [
  "main",
  "brands",
  "company-prices",
  "learner-web",
  "learn",
  "editor",
  "player",
  "sites",
  "schools",
  "people",
  "teams",
  "api",
] as const;

/** Every place a translation is stored: the web's packages, then the strings only the native apps show. */
export const PACKAGES = [...WEB_PACKAGES, "native"] as const;

export type PackageName = (typeof PACKAGES)[number];

/** The apps whose English is read where their developers write it and whose translations a build generates. */
export type NativePlatform = "android" | "apple";

/** Printf conversions per argument name (`d`, `s`), from Apple's and Android's source strings. */
export type Kinds = Partial<Record<string, string>>;

type CatalogMessage = {
  id: string;
  english: string;
  comment: string;
  translations: Partial<Record<string, string>>;
  kinds?: Kinds;
};

export type Catalog = {
  packageName: PackageName | NativePlatform;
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
    key: `${RAW}${english.trim()}`,
    names: [],
    numbers: new Set(),
    selectors: [],
    sourceExact: new Set(),
    tags: [],
  };
}

export function isWeb({ catalog }: Occurrence) {
  return WEB_PACKAGES.some((name) => name === catalog.packageName);
}

export function isStored({ catalog }: Occurrence) {
  return PACKAGES.some((name) => name === catalog.packageName);
}

export function occurrencesOf<CatalogType extends Catalog>(catalogs: CatalogType[]) {
  return catalogs.flatMap((catalog) =>
    catalog.messages.flatMap((message): Occurrence<CatalogType>[] => {
      if (!message.english.trim()) {
        return [];
      }

      const shape = shapeOf({ english: message.english }) ?? plainShape(message.english);

      return [{ catalog, message, senses: sensesOf(message.comment), shape }];
    }),
  );
}

/** The sense an occurrence belongs to; one carrying two is reported by the check and grouped by its first. */
function senseOf(occurrence: Occurrence) {
  return occurrence.senses[0] ?? "";
}

/** What makes two copies one string: the English and its sense, on every platform. */
export function identityOf(occurrence: Occurrence) {
  return `${occurrence.shape.key}\u{0}${senseOf(occurrence)}`;
}

export function groupsOf<CatalogType extends Catalog>(catalogs: CatalogType[]) {
  const occurrences = occurrencesOf(catalogs);

  const byIdentity = Map.groupBy(occurrences, (occurrence) => identityOf(occurrence));

  return [...byIdentity.values()].map((members): Group<CatalogType> => ({
    english: members[0]?.message.english ?? "",
    occurrences: members,
    sense: members[0] ? senseOf(members[0]) : "",
  }));
}

/** Where “you” is another word for an adult one isn't close to. A school's app says that one, and Zoonk's own never does. */
const FORMAL_AT_SCHOOL = new Set(["de", "fr", "tr"]);

function isSchools({ catalog: { name, packageName } }: Occurrence) {
  const isNative = packageName === "android" || packageName === "apple";
  return packageName === "schools" || (isNative && readCatalogName(name).app === "schools");
}

/**
 * The copies of one string that owe each other the same words in this language. What only a school's app and a
 * company's say is about a class in one and colleagues in the other: “Away” is a student who missed it, or somebody on
 * vacation.
 */
export function alikeIn<CatalogType extends Catalog>(
  occurrences: Occurrence<CatalogType>[],
  locale: string,
): Occurrence<CatalogType>[][] {
  const isOnlyTheirs = occurrences.every(
    (occurrence) => isSchools(occurrence) || occurrence.catalog.packageName === "teams",
  );

  return FORMAL_AT_SCHOOL.has(locale) || isOnlyTheirs
    ? [...Map.groupBy(occurrences, (occurrence) => isSchools(occurrence)).values()]
    : [occurrences];
}

export function hasTranslation(occurrence: Occurrence, locale: string) {
  return Boolean(occurrence.message.translations[locale]?.trim());
}

/** What a learner reads in `locale`, comparable across copies of one string. */
export function wordingOf({ occurrence, locale }: { occurrence: Occurrence; locale: string }) {
  const translation = occurrence.message.translations[locale] ?? "";

  return (
    comparable({ locale, shape: occurrence.shape, translation }) ?? `${RAW}${translation.trim()}`
  );
}

export function addressOf(occurrence: Occurrence) {
  const { packageName, name } = occurrence.catalog;

  return isStored(occurrence)
    ? `${packageName}/${occurrence.message.id}`
    : `${packageName}/${name}/${occurrence.message.id}`;
}
