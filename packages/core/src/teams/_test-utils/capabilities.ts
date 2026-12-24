import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type OwnCapability, type TeamsCapability } from "../access/define-teams-capability";
import { listRecorded } from "./record-capabilities";

const CORE = resolve(import.meta.dirname, "../..");
const DEFINES = /\bdefine(?:Own|Teams)(?:Change|Read)(?=[<(])/gu;
const NOT_THEIRS = /\.test\.ts$|_test-utils\/|define-teams-capability\.ts$/u;

/** Found by reading the files, so nobody has to list a new one, or can forget to. */
const declared = globSync("**/*.ts", { cwd: CORE })
  .filter((file) => !NOT_THEIRS.test(file))
  .map((file) => resolve(CORE, file))
  .map((path) => ({ count: readFileSync(path, "utf8").match(DEFINES)?.length ?? 0, path }))
  .filter(({ count }) => count > 0);

await Promise.all(declared.map(({ path }) => import(path)));

const all = listRecorded();
const expected = declared.reduce((sum, { count }) => sum + count, 0);

if (all.length !== expected) {
  throw new Error(
    `Core declares ${expected} capabilities and the tests see ${all.length}. Give each a name of its own, and declare it when its file loads.`,
  );
}

function isTeams(capability: OwnCapability | TeamsCapability): capability is TeamsCapability {
  return "needs" in capability;
}

export const TEAMS_CAPABILITIES: readonly TeamsCapability[] = all.filter((one) => isTeams(one));

export const OWN_CAPABILITIES: readonly OwnCapability[] = all.filter(
  (one): one is OwnCapability => !isTeams(one),
);

function findNamed<Capability extends { name: string }>(
  capabilities: readonly Capability[],
  name: string,
): Capability {
  const found = capabilities.find((capability) => capability.name === name);

  if (!found) {
    throw new Error(`No capability is called ${name}.`);
  }

  return found;
}

export function innerTeams(name: string): TeamsCapability {
  return findNamed(TEAMS_CAPABILITIES, name);
}

export function innerOwn(name: string): OwnCapability {
  return findNamed(OWN_CAPABILITIES, name);
}
