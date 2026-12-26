import { normalizeForSearch } from "@zoonk/utils/string";
import { type Stage } from "../places/place-schema";
import { quietName } from "./quiet-name";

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
  /** As its people write it: "Alder, OR". */
  town: string | null;
};

/** A school's or a person's name as it's saved to be found, and what somebody types to find it. */
export function toSchoolSearch(...parts: (string | null)[]): string {
  return normalizeForSearch(parts.filter(Boolean).join(" ")).replaceAll(/[^\p{L}\p{N} ]/gu, "");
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
