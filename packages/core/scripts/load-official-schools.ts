import { createReadStream } from "node:fs";
import { closeDatabase } from "@zoonk/db";
import { loadOfficialSchools } from "../src/schools/official-schools/load-official-schools";
import { parseListArguments } from "./official-list-arguments";

const { name, path, stagesPath } = parseListArguments();

const result = await loadOfficialSchools({
  files: {
    schools: createReadStream(path),
    ...(stagesPath && { stages: createReadStream(stagesPath) }),
  },
  name,
});

process.stdout.write(`${JSON.stringify(result)}\n`);
await closeDatabase();
