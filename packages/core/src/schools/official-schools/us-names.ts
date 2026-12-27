import { type Shortened, spellOut } from "./spell-out";

const SHORTENED: Shortened = [
  // The company behind a school, or whoever gets its mail.
  [/^c\/o\s+/giu, ""],
  [/^.+\bd\/?b\/?a\b[:\s]*/giu, ""],
  [/\s*\bc\/o\b.*$/giu, ""],
  [/[\s,]*\b(?:inc|llc|ltd|corp)\b[.;]?(?=$|\s*[,-])/giu, ""],
  [/^(?<name>.+?),?\s*\(the\)$/giu, "The $<name>"],
  // What kind of school, at the end of its name: "EL" anywhere else is Spanish.
  [/\b(?:jr\.?|j)[\s/-]*(?:sr\.?|s)[\s.]*h\.?\s?s?\.?$/giu, "Junior/Senior High School"],
  [/(?<=\s)(?:jhs|j\.? ?h\.?(?: ?s\.?)?)$/giu, "Junior High School"],
  [/(?<=\s)(?:shs|s\.? h\.? s\.?)$/giu, "Senior High School"],
  [/(?<=\s)h\.? ?s\.?$/giu, "High School"],
  [/(?<=\s)h\.? s\.?(?=\s)/giu, "High School"],
  [/(?<=\s)m\.? ?s\.?$/giu, "Middle School"],
  [/(?<=\s)e\.? ?s\.?$/giu, "Elementary School"],
  [/(?<=\s)(?:elem?|el)\.?$/giu, "Elementary"],
  [/(?<=\s)pri\.?$/giu, "Primary"],
  [/(?<=\s)int\.?$/giu, "Intermediate"],
  [/\belem\b\.?/giu, "Elementary"],
  [/(?<=\s)el (?=sch\b|school\b)/giu, "Elementary "],
  [/\b(?:sch|schl)\b\.?/giu, "School"],
  [/\bcn?tr\b\.?/giu, "Center"],
  [/\btwp\b\.?/giu, "Township"],
  [/\bacad\b\.?/giu, "Academy"],
  [/\bchtr\b\.?/giu, "Charter"],
  [/\bintl\b\.?/giu, "International"],
  [/\bkdgn\b\.?/giu, "Kindergarten"],
  [/\bmtn\b\.?/giu, "Mountain"],
  [/\bft\b\.?/giu, "Fort"],
  [/(?<=\s)co\b\.?(?=\s)/giu, "County"],
];

/** A school of the United States as its people say it: "LINCOLN EL" is Lincoln Elementary. */
export function sayUsName(name: string): string {
  return spellOut(name, SHORTENED) || name;
}

const TOWN_SHORTENED: Shortened = [
  [/^ft\b\.?/giu, "Fort"],
  [/^so\b\.?/giu, "South"],
  [/\bhts\b\.?/giu, "Heights"],
  [/\bspgs\b\.?/giu, "Springs"],
  [/\btwp\b\.?/giu, "Township"],
];

export function sayUsTown(town: string): string {
  return spellOut(town, TOWN_SHORTENED);
}
