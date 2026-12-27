import { OFFICIAL_LISTS, type OfficialListName } from "../src/schools/official-schools/sources";

function isList(value: string): value is OfficialListName {
  return value in OFFICIAL_LISTS;
}

/** The list and its file, then the file of stages when it has one. */
export function parseListArguments() {
  const [name = "", path = "", stagesPath] = process.argv.slice(2);

  if (!isList(name) || !path) {
    throw new Error(
      `Pass a list (${Object.keys(OFFICIAL_LISTS).join(", ")}) and its unzipped file, then its file of stages when it has one`,
    );
  }

  return { name, path, stagesPath };
}
