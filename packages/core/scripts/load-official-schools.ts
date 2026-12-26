import { createReadStream } from "node:fs";
import { closeDatabase } from "@zoonk/db";
import { loadOfficialSchools } from "../src/schools/official-schools/load-official-schools";
import { OFFICIAL_LISTS, type OfficialListName } from "../src/schools/official-schools/sources";

const [name = "", path = "", stagesPath] = process.argv.slice(2);

function isList(value: string): value is OfficialListName {
  return value in OFFICIAL_LISTS;
}

if (!isList(name) || !path) {
  throw new Error(
    `Pass a list (${Object.keys(OFFICIAL_LISTS).join(", ")}) and its unzipped file, then its file of stages when it has one`,
  );
}

const result = await loadOfficialSchools({
  files: {
    schools: createReadStream(path),
    ...(stagesPath && { stages: createReadStream(stagesPath) }),
  },
  name,
});

process.stdout.write(`${JSON.stringify(result)}\n`);
await closeDatabase();
