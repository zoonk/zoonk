import { normalizeForSearch } from "@zoonk/utils/string";

/** What people type for the same thing. A name that says one is found by the others too. */
const SAME = {
  BR: [
    ["em", "escola municipal"],
    ["ee", "escola estadual"],
    ["emeb", "escola municipal de educacao basica"],
    ["emef", "escola municipal de ensino fundamental"],
    ["emei", "escola municipal de educacao infantil"],
    ["emeief", "emeif", "escola municipal de educacao infantil e ensino fundamental"],
    ["cei", "centro de educacao infantil"],
    ["cmei", "cemei", "centro municipal de educacao infantil"],
    ["ce", "colegio estadual", "centro de ensino"],
    ["cef", "centro de ensino fundamental"],
    ["cem", "centro de ensino medio"],
    ["eeb", "escola de educacao basica"],
    ["eef", "escola de ensino fundamental"],
    ["eeefm", "escola estadual de ensino fundamental e medio"],
    ["edi", "espaco de desenvolvimento infantil"],
    ["ue", "unidade escolar"],
    ["cel", "coronel"],
    ["dr", "doutor"],
    ["dra", "doutora"],
    ["jd", "jardim"],
    ["n sra", "nossa senhora"],
    ["pe", "padre"],
    ["profa", "professora"],
    ["sta", "santa"],
    ["sto", "santo"],
  ],
  GB: [
    ["and", "&"],
    ["cofe", "ce", "c of e", "church of england"],
    ["cp", "community primary"],
    ["rc", "roman catholic"],
    ["st", "saint"],
    ["va", "voluntary aided"],
    ["vc", "voluntary controlled"],
  ],
  US: [
    ["and", "&"],
    ["es", "elementary", "elementary school"],
    ["ft", "fort"],
    ["hs", "high", "high school"],
    ["is", "intermediate", "intermediate school"],
    ["jhs", "junior high", "junior high school"],
    ["ms", "middle", "middle school"],
    ["mt", "mount"],
    ["ps", "public school"],
    ["st", "saint"],
  ],
} as const;

/** The other ways to type a name, for where its school is. */
export function listOtherSpellings({ name, place }: { name: string; place: string }): string[] {
  const country = Object.entries(SAME).find(([code]) => place.startsWith(code));
  const said = ` ${normalizeForSearch(name).replaceAll(/[^\p{L}\p{N}& ]/gu, "")} `;

  return (country?.[1] ?? []).flatMap((same: readonly string[]) =>
    same.some((words) => said.includes(` ${words} `))
      ? same.filter((words) => !said.includes(` ${words} `))
      : [],
  );
}
