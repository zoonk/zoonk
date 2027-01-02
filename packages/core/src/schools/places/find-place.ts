import { PLACE_FILES } from "./files";
import { type ParsedPlaceFile, type PlaceFile, placeFileSchema } from "./place-file-schema";
import { type SchoolChanges, schoolChangesSchema } from "./place-schema";
import { type PlaceWords } from "./place-words-schema";
import { type EarlyWriting } from "./writing-stages-schema";

type AlwaysSet =
  | "attendance"
  | "curricula"
  | "diary"
  | "exams"
  | "help"
  | "holidays"
  | "keeps"
  | "languages"
  | "minimums"
  | "passing"
  | "reportCard"
  | "rollOrder"
  | "scales"
  | "stages"
  | "subjects"
  | "terms"
  | "week"
  | "words"
  | "year";

/** A place with everything its parents fill for it. */
export type Place = ParsedPlaceFile &
  Required<Pick<ParsedPlaceFile, AlwaysSet>> & {
    earlyWriting: EarlyWriting;
    /** False when no file covers this country, so nothing here comes from its rules. */
    prepared: boolean;
  };

const DEFAULT_CODE = "default";
const ISO_CODE = /^[A-Z]{2}(?:-[A-Z0-9]{1,3})?$/u;

/** Every page asks for its place several times, and a file never changes while the server runs. */
const parsedFiles = new WeakMap<PlaceFile, ParsedPlaceFile>();

function parseFile(file: PlaceFile): ParsedPlaceFile {
  const parsed = parsedFiles.get(file) ?? placeFileSchema.parse(file);
  parsedFiles.set(file, parsed);
  return parsed;
}

function mergeWords(parent: PlaceWords = {}, child: PlaceWords = {}): PlaceWords {
  const languages = new Set([...Object.keys(parent), ...Object.keys(child)]);

  return Object.fromEntries(
    [...languages].map((language) => [language, { ...parent[language], ...child[language] }]),
  );
}

function mergeByKey<T extends { key: string }>(parent: T[] = [], child: T[] = []): T[] {
  return [...new Map([...parent, ...child].map((entry) => [entry.key, entry])).values()];
}

/** Holidays, exams, words, early writing and how long things stay add to the parent's. Any other field a child fills replaces the parent's. */
function inherit({
  child,
  parent,
}: {
  child: Partial<ParsedPlaceFile>;
  parent: ParsedPlaceFile;
}): ParsedPlaceFile {
  return {
    ...parent,
    ...child,
    earlyWriting: { ...parent.earlyWriting, ...child.earlyWriting },
    exams: mergeByKey(parent.exams, child.exams),
    holidays: mergeByKey(parent.holidays, child.holidays),
    keeps: { ...parent.keeps, ...child.keeps },
    words: mergeWords(parent.words, child.words),
  };
}

function getCountry(code: string): string {
  return code.split("-", 1)[0] ?? code;
}

function findChain(code: string, files: readonly PlaceFile[]): PlaceFile[] {
  const file =
    files.find((place) => place.code === code) ??
    files.find((place) => place.code === getCountry(code)) ??
    files.find((place) => place.code === DEFAULT_CODE);

  if (!file) {
    return [];
  }

  return file.parent ? [...findChain(file.parent, files), file] : [file];
}

function isComplete(place: ParsedPlaceFile): place is Place {
  return Boolean(
    place.attendance &&
    place.diary &&
    place.earlyWriting?.lists &&
    place.earlyWriting.subjects &&
    place.passing &&
    place.keeps &&
    place.scales &&
    place.stages &&
    place.terms,
  );
}

/**
 * Any country or region of ISO 3166 works: one with no file of its own gets its country's, then the
 * usual starting points. A school's own changes come last.
 */
export function findPlace({
  changes = {},
  code,
  files = PLACE_FILES,
}: {
  changes?: SchoolChanges;
  code: string;
  files?: readonly PlaceFile[];
}): Place {
  if (code !== DEFAULT_CODE && !ISO_CODE.test(code)) {
    throw new Error(`${code} isn't an ISO 3166 code`);
  }

  const [first, ...rest] = findChain(code, files).map((file) => parseFile(file));

  if (!first) {
    throw new Error(`The place ${code} has no default to complete it`);
  }

  const merged = [...rest, schoolChangesSchema.parse(changes)].reduce<ParsedPlaceFile>(
    (parent, child) => inherit({ child, parent }),
    first,
  );

  if (!isComplete(merged)) {
    throw new Error(`The place ${code} has no default to complete it`);
  }

  return { ...merged, code, prepared: rest.length > 0 };
}
