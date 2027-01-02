import { parseArgs } from "node:util";
import { z } from "zod";
import {
  operationsIn,
  schemasIn,
  withoutDeprecated,
} from "../../apps/api/contract/contract-parts.mts";
import { type Node, isObject } from "../../apps/api/contract/native-union-names.mts";
import { prepareContract } from "../../apps/api/contract/project.mts";
import { type Store } from "./app-release.mts";
import {
  type ContractChange,
  calls,
  callsByName,
  contractChanges,
  sourceWords,
} from "./contract-changes.mts";
import { REMOVED, plainText } from "./contract-questions.mts";
import olderEvents from "./events-2.13.0.json" with { type: "json" };
import {
  type Build,
  type StoreBuilds,
  raiseProblems,
  storeBuildsSchema,
  supportedBuilds,
  toBuild,
} from "./store-builds.mts";
import {
  type Files,
  commitOf,
  filesAt,
  readOne,
  readStoreRefs,
  workingTree,
} from "./store-git.mts";
import { type WebRoutes, losesRoutes, lostAddresses, readWebRoutes } from "./store-routes.mts";

const BUILDS = "apps/store-builds.json";
const CONTRACT = "apps/api/contract/openapi.json";

/** Where the first builds' release keeps the contract they read, already prepared for Android. */
const FIRST_CONTRACT = "apps/android/api/openapi.json";

const APPS: Record<Store, { folders: string[]; source: RegExp; unknownValues: string }> = {
  android: {
    folders: ["apps/android"],
    source: /\/src\/main\/(?:.*\.kt|AndroidManifest\.xml)$/u,
    unknownValues: "apps/android/unknown-values.json",
  },
  ios: {
    folders: ["apps/apple/Zoonk", "apps/apple/ZoonkShared", "apps/apple/ZoonkCore/Sources"],
    source: /\.swift$/u,
    unknownValues: "apps/apple/unknown-values.json",
  },
};

const contractSchema = z.record(z.string(), z.unknown());

function parseContract(text: string): Node {
  return contractSchema.parse(JSON.parse(text));
}

/** Both sides take Android's names and shapes, since the first builds' contract has no others. */
function prepared(contract: Node): Node {
  return contractSchema.parse(prepareContract(contract, "android"));
}

/** The API and the site the builds are compared with. */
type Current = { contract: string; name: string; routes: WebRoutes; storeBuilds: StoreBuilds };

async function readCurrent(files: Files, name: string): Promise<Current> {
  const [contract, storeBuilds, routes] = await Promise.all([
    readOne(files, CONTRACT),
    readOne(files, BUILDS),
    readWebRoutes(files),
  ]);

  if (!contract || !storeBuilds) {
    throw new Error(`${name} has no ${contract ? BUILDS : CONTRACT}, so nothing can be compared.`);
  }

  return { contract, name, routes, storeBuilds: storeBuildsSchema.parse(JSON.parse(storeBuilds)) };
}

/** A contract from before events were in it, with the ones v2.13.0 reads. */
function withOlderEvents(contract: Node): Node {
  const operations = new Map(Object.entries(olderEvents.operations));

  for (const { operation } of operationsIn(contract)) {
    const events = operations.get(String(operation.operationId));

    if (events) {
      operation["x-events"] = events;
    }
  }

  const { components } = contract;
  const schemas = { ...schemasIn(contract), ...olderEvents.schemas };
  return { ...contract, components: { ...(isObject(components) && components), schemas } };
}

/** Compares each contract once, however many builds read it. */
function contractReader(current: Current) {
  const compared = new Map<string, Promise<ContractChange[]>>();

  async function compare(files: Files, path: string, unknownValues: string[]) {
    const text = (await readOne(files, path)) ?? "";

    if (text === current.contract) {
      return [];
    }

    const contract = parseContract(text);

    return contractChanges({
      current: prepared(parseContract(current.contract)),
      released:
        path === CONTRACT ? prepared(withoutDeprecated(contract)) : withOlderEvents(contract),
      unknownValues,
    });
  }

  return async function changesFor({ platform, tag }: Build, files: Files) {
    const { unknownValues } = APPS[platform];
    const found = await files.list([CONTRACT, FIRST_CONTRACT, unknownValues]);
    const [contract] = found.filter(({ path }) => path !== unknownValues).toReversed();
    const list = found.find(({ path }) => path === unknownValues);

    if (!contract) {
      throw new Error(`${tag} has no API contract, so it can't be compared.`);
    }

    const key = `${contract.id} ${list?.id ?? ""}`;

    const values = list ? z.array(z.string()).parse(JSON.parse(await files.readAll([list]))) : [];

    const changes = compared.get(key) ?? compare(files, contract.path, values);
    compared.set(key, changes);
    return changes;
  };
}

type Question = { asked: string; operation: string };
type Findings = { broken: string[]; questions: Question[] };

const PAGE = "open";

async function findings({
  build,
  changesFor,
  current,
}: {
  build: Build;
  changesFor: ReturnType<typeof contractReader>;
  current: Current;
}): Promise<Findings> {
  const files = filesAt(build.commit);
  const app = APPS[build.platform];

  const [changes, routes] = await Promise.all([changesFor(build, files), readWebRoutes(files)]);

  if (changes.length === 0 && !losesRoutes({ current: current.routes, released: routes })) {
    return { broken: [], questions: [] };
  }

  const inFolders = await files.list(app.folders);
  const source = await files.readAll(inFolders.filter(({ path }) => app.source.test(path)));
  const words = sourceWords(source);

  const inContract = changes
    .filter((change) => calls(words, change))
    .map((change) => {
      const named = callsByName(words, change);
      // Common words can spell the address of an operation no app calls, so someone looks.
      const asked = change.asked ?? (named ? null : plainText(change));

      return {
        asked,
        breaks: !asked || (asked === REMOVED && named),
        operation: `${change.operation} ${change.path}`,
        text: change.text,
      };
    });

  const pages = lostAddresses({
    current: current.routes,
    platform: build.platform,
    released: routes,
    source,
  }).map((address) => ({
    asked: REMOVED,
    breaks: true,
    operation: `${PAGE} ${address}`,
    text: "no page answers this address, which the app opens or returns to",
  }));

  const open = [...inContract, ...pages].filter(
    ({ asked, operation }) =>
      !current.storeBuilds.handled.some(
        (entry) =>
          entry.builds.includes(build.tag) && entry.changes[asked ?? ""]?.includes(operation),
      ),
  );

  return {
    broken: open
      .filter(({ breaks }) => breaks)
      .map(({ operation, text }) => `${operation}: ${text}`),
    questions: open.flatMap(({ asked, breaks, operation }) =>
      asked && !breaks ? [{ asked, operation }] : [],
    ),
  };
}

function section(title: string, lines: string[], advice: string) {
  return lines.length > 0
    ? `${title}\n${lines.map((line) => `  ${line}`).join("\n")}\n${advice}\n\n`
    : "";
}

const NOT_IN_A_STORE = `No learner has this build yet, so nothing needs to stay for it. It was built from another version than the one it would talk to: release that version first, or send the store a build of the one in production.`;

function report({
  current,
  findings: { broken, questions },
  isCandidate,
  tags,
}: {
  current: Current;
  findings: Findings;
  isCandidate: boolean;
  tags: string[];
}): string {
  const names = tags.join(", ");
  const [newest = ""] = tags;

  const handled = [...Map.groupBy(questions, ({ asked }) => asked)].map(([change, uses]) =>
    JSON.stringify({
      builds: tags,
      changes: { [change]: [...new Set(uses.map(({ operation }) => operation))] },
      why: "",
    }),
  );

  return [
    section(
      `error: ${names} can't work with ${current.name}:`,
      broken,
      isCandidate
        ? NOT_IN_A_STORE
        : `Learners have these apps installed. Keep every operation, field, value and page they use. For a feature you removed, answer "nothing" in the shape they know: null or an empty list. Mark a field or an operation only they read "deprecated", and new apps never learn it; a page may redirect. An operation may go once nothing in those builds leads to it, such as one behind a card for an answer that is now always null: record it under "handled" in ${BUILDS} as {"builds": ${JSON.stringify(tags)}, "changes": {"${REMOVED}": ["GET /example"]}, "why": "what no longer leads there"}.`,
    ),
    section(
      `error: ${names} may lose something with ${current.name}:`,
      handled,
      `Read how each build's code handles each one (git grep <type> ${newest} -- apps/apple apps/android). An iOS model with no fallback for a new value fails its whole screen. Keep what they can't handle as it was. When it shows something sensible, copy the line into "handled" in ${BUILDS} and say why.`,
    ),
  ].join("");
}

async function errorsFor({
  builds,
  current,
  isCandidate,
}: {
  builds: Build[];
  current: Current;
  isCandidate: boolean;
}): Promise<string> {
  const changesFor = contractReader(current);

  const found = await Promise.all(
    builds.map(async (build) => ({
      build,
      result: await findings({ build, changesFor, current }),
    })),
  );

  return [...Map.groupBy(found, ({ result }) => JSON.stringify(result)).values()]
    .map((same) => {
      const tags = same.map(({ build }) => build.tag);
      return same[0] ? report({ current, findings: same[0].result, isCandidate, tags }) : "";
    })
    .join("");
}

async function readRaise(mainCommit: string | null, current: Current, today: string) {
  const text = mainCommit && (await readOne(filesAt(mainCommit), BUILDS));
  const parsed = text ? storeBuildsSchema.safeParse(JSON.parse(text)).data : undefined;

  return parsed ? raiseProblems({ main: parsed, storeBuilds: current.storeBuilds, today }) : [];
}

function candidates(names: string[], tags: Map<string, string>): Build[] {
  return names.map((name) => {
    const build = toBuild(name, tags.get(name) ?? "");

    if (!build?.commit) {
      throw new Error(`${name} isn't a build's tag, such as ios-v2.14.0, that origin has.`);
    }

    return build;
  });
}

/**
 * With no options, compares every supported build with the working tree. `--against` names a release
 * or `origin/main` to compare with instead, and `--candidate` the tag of a build to check before it
 * goes to a store. Both repeat.
 */
async function main() {
  const { against, candidate } = parseArgs({
    options: {
      against: { default: [], multiple: true, type: "string" },
      candidate: { default: [], multiple: true, type: "string" },
    },
  }).values;

  const today = new Date().toISOString().slice(0, "2026-12-22".length);
  const refs = await readStoreRefs();

  if (refs.offline) {
    process.stderr.write("warning: origin can't be reached, so only this clone's tags count.\n");
  }

  const currents = await Promise.all(
    against.length > 0
      ? against.map(async (ref) => {
          const commit = ref === "origin/main" && refs.main ? refs.main : await commitOf(ref);
          return readCurrent(filesAt(commit), `Zoonk at ${ref}`);
        })
      : [readCurrent(workingTree, "this version of Zoonk")],
  );

  const results = await Promise.all(
    currents.map(async (current) => {
      const isCandidate = candidate.length > 0;

      const builds = isCandidate
        ? candidates(candidate, refs.tags)
        : supportedBuilds({ storeBuilds: current.storeBuilds, tags: refs.tags, today });

      const raise = against.length > 0 ? [] : await readRaise(refs.main, current, today);

      return {
        errors: [
          ...raise.map((problem) => `${problem}\n\n`),
          await errorsFor({ builds, current, isCandidate }),
        ],
        passed: `${builds.map(({ tag }) => tag).join(", ")} can work with ${current.name}.\n`,
      };
    }),
  );

  const errors = results.flatMap((result) => result.errors).join("");

  if (errors) {
    process.stderr.write(`${errors}"Apps in the stores" in apps/api/AGENTS.md has the rules.\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(results.map(({ passed }) => passed).join(""));
  }
}

await main();
