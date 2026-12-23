import { normalizeString } from "@zoonk/utils/string";
import { type Stage } from "../places/place-schema";

/** One line of an official list, with only what opening a school needs. */
export type OfficialSchoolLine = {
  email: string | null;
  isPublic: boolean | null;
  name: string;
  number: string;
  phone: string | null;
  place: string;
  searchName: string;
  /** Keys of the place's stages or grades it teaches. Empty when the list doesn't say. */
  stages: string[];
  /** As its people write it: "Albertville, AL". */
  town: string | null;
};

const SMALL_WORDS = new Set("and at da das de do dos e for in of on the to".split(" "));
/** Initials: no vowel to say, one or two letters, or a number in it. The lists' own ones have vowels. */
const INITIALS =
  /^(?:[ivx]+|[a-z]{1,2}|(?:[a-z]\.)+|[^aeiouy.]{3,}|.*\d.*|ccaa|ced|cede|cef|cei|cem|cepi|cemei|ceeja|ciep|cmei|eieef|eeef|eeem|eefm|eei|emef|emei|emeb|emeief|ueb|umei|apae|sesi|senai|sesc|ies|isd|ymca)$/iu;

const SHORT_NAMES = new Set("al dr el fr la le mr mt no sr sra st ste".split(" "));

/** Most of these lists shout. "MT. PILGRIM CHRISTIAN ACADEMY" and "ESCOLA MUNICIPAL DO RIO" are read out loud. */
export function quietName(text: string): string {
  const clean = text.replaceAll(/\s+/gu, " ").trim();

  if (clean !== clean.toUpperCase()) {
    return clean;
  }

  return clean
    .split(" ")
    .map((word, index) => {
      const small = word.toLowerCase();

      if (index > 0 && SMALL_WORDS.has(small)) {
        return small;
      }

      return INITIALS.test(word) && !SHORT_NAMES.has(small)
        ? word
        : small.replaceAll(/(?<=^|[-('"/.])\p{L}/gu, (letter) => letter.toUpperCase());
    })
    .join(" ");
}

export function toSchoolSearch(...parts: (string | null)[]): string {
  return normalizeString(parts.filter(Boolean).join(" ")).replaceAll(/[^\p{L}\p{N} ]/gu, "");
}

export function toLine({
  name,
  region,
  town,
  ...line
}: Omit<OfficialSchoolLine, "searchName" | "town"> & {
  region: string | null;
  town: string;
}): OfficialSchoolLine {
  const said = quietName(name);
  const place = [quietName(town), region].filter(Boolean).join(", ") || null;
  return { ...line, name: said, searchName: toSchoolSearch(said, place), town: place };
}

/** The part of a place's grades that a school teaches, or all of them when none is named. */
export function pickStages({
  offered,
  stages,
}: {
  offered: readonly string[];
  stages: readonly Stage[];
}): Stage[] {
  const picked = stages.flatMap((stage) => {
    const grades = offered.includes(stage.key)
      ? stage.grades
      : stage.grades.filter(({ key }) => offered.includes(key));

    return grades.length > 0 ? [{ ...stage, grades }] : [];
  });

  return picked.length > 0 ? picked : [...stages];
}
