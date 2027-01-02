import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bnccFilesSchema, readBncc } from "../src/schools/curricula/sources/bncc";

const OUTPUT = join(import.meta.dirname, "../src/schools/curricula/generated/bncc.json");
const [folder] = process.argv.slice(2);

if (!folder) {
  throw new Error("Pass a clone of github.com/bncc-dev/bncc-dados");
}

function read(file: string): unknown {
  return JSON.parse(readFileSync(join(folder ?? "", "dados", file), "utf8"));
}

const curricula = readBncc(
  bnccFilesSchema.parse({
    computing: read("computacao-2022/computacao.json"),
    early: read("bncc-2018/educacao-infantil.json"),
    high: read("bncc-2018/ensino-medio.json"),
    primary: read("bncc-2018/ensino-fundamental.json"),
    structure: read("bncc-2018/estrutura.json"),
  }),
);

const rows = curricula.map(
  ({ framework, items }) =>
    `{"framework":${JSON.stringify(framework)},"items":[\n${items.map((item) => JSON.stringify(item)).join(",\n")}\n]}`,
);

writeFileSync(OUTPUT, `[${rows.join(",\n")}]\n`);
