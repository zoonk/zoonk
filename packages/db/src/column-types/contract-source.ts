import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Each enum's stored values that our code names differently, by database type. */
export type EnumNames = Record<string, Record<string, string>>;

type ContractEnum = { members: { name: string; stored: string }[]; name: string; typeName: string };

/** What the contract's own files say that Prisma's output leaves out: each enum's names beside its stored values. */
export function readContractSource(directory: string): { enums: ContractEnum[]; models: string[] } {
  const source = readdirSync(directory)
    .filter((file) => file.endsWith(".prisma"))
    .toSorted()
    .map((file) => readFileSync(join(directory, file), "utf8"))
    .join("\n");

  const enums = [
    ...source.matchAll(/^ {2}native_enum (?<name>\w+) \{\n(?<body>[\s\S]*?)^ {2}\}/gmu),
  ].map(({ groups }) => {
    const { body = "", name = "" } = groups ?? {};

    return {
      members: [...body.matchAll(/^ {4}(?<member>\w+) = "(?<stored>[^"]+)"/gmu)].map((match) => ({
        name: match.groups?.member ?? "",
        stored: match.groups?.stored ?? "",
      })),
      name,
      typeName: /@@map\("(?<type>[^"]+)"\)/u.exec(body)?.groups?.type ?? name,
    };
  });

  const models = [...source.matchAll(/^ {2}model (?<name>\w+) \{/gmu)].map(
    ({ groups }) => groups?.name ?? "",
  );

  return { enums, models };
}
