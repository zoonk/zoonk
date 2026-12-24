import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readContractSource } from "./contract-source.ts";
import { readEnumNames } from "./enum-names.ts";

/** Writes what Prisma's contract doesn't: enum objects, each model's row type and the enum names the client translates. */
const source = join(import.meta.dirname, "../contract");
const output = join(import.meta.dirname, "../generated/contract");
const contract = readContractSource(source);

const enums = contract.enums.map(({ members, name }) => {
  const entries = members.map((member) => `  ${member.name}: "${member.name}",`);
  return `export const ${name} = {\n${entries.join("\n")}\n} as const;\n\nexport type ${name} = (typeof ${name})[keyof typeof ${name}];\n`;
});

const models = contract.models.map((name) => `export type ${name} = Row<Models.public_${name}>;`);

mkdirSync(output, { recursive: true });
writeFileSync(join(output, "enums.ts"), enums.join("\n"));

writeFileSync(
  join(output, "models.ts"),
  `import { type Row } from "../../row";\nimport { type Models } from "./contract";\n\n${models.join("\n")}\n`,
);

writeFileSync(
  join(output, "enum-names.json"),
  `${JSON.stringify(readEnumNames(source), null, 2)}\n`,
);
