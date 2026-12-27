import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { readOfficialList } from "../src/schools/official-schools/read-official-list";
import { parseListArguments } from "./official-list-arguments";

const { name, path, stagesPath } = parseListArguments();

const lines = readOfficialList({
  files: {
    schools: createReadStream(path),
    ...(stagesPath && { stages: createReadStream(stagesPath) }),
  },
  name,
});

async function* print() {
  for await (const line of lines) {
    yield `${JSON.stringify(line)}\n`;
  }
}

// `pnpm zoonk staff load-schools` reads these, so a file is parsed away from the process that holds a login.
try {
  await pipeline(Readable.from(print()), process.stdout);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
