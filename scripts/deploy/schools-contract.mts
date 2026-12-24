import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { schemasIn } from "../../apps/api/contract/contract-parts.mts";
import { type Node, isObject } from "../../apps/api/contract/native-union-names.mts";
import { CONTRACT_PATH, SCHOOLS_CONTRACT_PATH } from "../../apps/api/contract/project.mts";

/**
 * What the schools' apps may read, kept from the day their contract began. Once a build of theirs is in a
 * store, its own tag keeps what it reads, as the learners' apps' do, and this file goes.
 */
const FIRST_VERSION_PATH = fileURLToPath(
  new URL("../../apps/api/contract/schools-first-version.json", import.meta.url),
);

/** What only people read, or what an answer never fails on. */
const UNREAD = new Set(["description", "example", "pattern", "summary", "tags"]);

function withoutWords(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => withoutWords(item));
  }

  return isObject(value)
    ? Object.fromEntries(
        Object.entries(value).flatMap(([key, child]) =>
          // A field may be called `description` too, and then it holds a schema.
          UNREAD.has(key) && !isObject(child) ? [] : [[key, withoutWords(child)]],
        ),
      )
    : value;
}

function readContract(path: string): Node {
  const contract: unknown = JSON.parse(readFileSync(path, "utf8"));

  if (!isObject(contract)) {
    throw new Error(`${path} isn't a contract. Run pnpm openapi:generate.`);
  }

  return contract;
}

/** The contract as an app reads it. A lesson's own types are left open: the learners' contract keeps those. */
export function readSchoolsContract(): Node {
  const contract = readContract(SCHOOLS_CONTRACT_PATH);
  const ofLearners = schemasIn(readContract(CONTRACT_PATH));

  const schemas = Object.fromEntries(
    Object.entries(schemasIn(contract)).map(([name, schema]) => [
      name,
      name in ofLearners ? {} : schema,
    ]),
  );

  const { components } = contract;

  const read = withoutWords({
    ...contract,
    components: { ...(isObject(components) && components), schemas },
  });

  return isObject(read) ? read : {};
}

export function readFirstVersion(): Node {
  return readContract(FIRST_VERSION_PATH);
}

if (import.meta.main) {
  writeFileSync(FIRST_VERSION_PATH, `${JSON.stringify(readSchoolsContract())}\n`);
}
