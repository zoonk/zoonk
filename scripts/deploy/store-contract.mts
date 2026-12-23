import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { projectContract } from "../../apps/api/contract/project.mts";

const CONTRACT = "apps/api/contract/openapi.json";
const BUILDS = "apps/store-builds.json";
const OUTPUT_LIMIT_MB = 256;
const OUTPUT_LIMIT = OUTPUT_LIMIT_MB * 1024 * 1024;
const ROOT = resolve(import.meta.dirname, "../..");

const SOURCES = {
  Android: [":(glob)apps/android/**/src/main/**/*.kt"],
  iOS: [":(glob)apps/apple/Zoonk/**/*.swift", ":(glob)apps/apple/ZoonkCore/Sources/**/*.swift"],
};

/** What someone read the builds to handle (`stage=dayAfter`), in which operations, and why it's safe there. */
const handledSchema = z.strictObject({
  change: z.string(),
  operations: z.array(z.string()),
  why: z.string().trim().min(1),
});

/** The builds that count, under the release both were built from. */
const buildsSchema = z.array(
  z.strictObject({
    Android: z.string().optional(),
    contract: z.string(),
    handled: z.array(handledSchema),
    iOS: z.string().optional(),
    release: z.string(),
  }),
);

type StoreBuilds = z.infer<typeof buildsSchema>[number];

const changesSchema = z.array(
  z.object({
    id: z.string(),
    level: z.number(),
    operation: z.string().optional(),
    operationId: z.string().optional(),
    path: z.string().optional(),
    text: z.string(),
  }),
);

export type ContractChange = z.infer<typeof changesSchema>[number];

const BREAKING = 3;

/** What every store build reads without trouble: a field it doesn't know and a looser limit, except a shorter list. */
const READABLE =
  /^response-(?!.*-min-items-).*(?:-property-added|-additional-properties-widened|-pattern-changed|-pattern-removed|-increased|-decreased|-unset)$/u;

/** Changes oasdiff calls harmless: iOS fails on a success status it doesn't know, and a renamed optional field just vanishes. */
const HARMFUL = new Set(["response-optional-property-removed", "response-success-status-added"]);

const REMOVED = "operation removed";

/** A field typed only `null`, named so a change to it can be told from a change to a real type. */
const ALWAYS_NULL = "always-null";

type Schema = Record<string, unknown>;

function isSchema(value: unknown): value is Schema {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * oasdiff pairs a union's variants by title, else by schema name, so a renamed schema would hide what changed inside it.
 * This titles each variant with its tag (`kind=choice`) and leaves out the generators' fallback variant, which the API never sends.
 */
function comparable(contract: string): string {
  const { components } = z
    .object({ components: z.object({ schemas: z.record(z.string(), z.unknown()) }) })
    .parse(JSON.parse(contract));

  function resolved(value: unknown): Schema {
    if (!isSchema(value)) {
      return {};
    }

    return typeof value.$ref === "string"
      ? resolved(components.schemas[value.$ref.replace("#/components/schemas/", "")])
      : value;
  }

  function fields(variant: unknown): Schema {
    const { properties } = resolved(variant);
    return isSchema(properties) ? properties : {};
  }

  function values(variant: unknown, key: string): unknown[] {
    const list = resolved(fields(variant)[key]).enum;
    return Array.isArray(list) ? list : [];
  }

  function titled(union: unknown[]): Schema {
    const variants = union.filter(
      (variant) =>
        !Object.keys(fields(variant)).some((key) =>
          values(variant, key).includes("__unknown_api_union_tag__"),
        ),
    );

    const objects = variants.filter((variant) => Object.keys(fields(variant)).length > 0);

    const tag = Object.keys(fields(objects[0])).find((key) => {
      const tags = objects.map((variant) => values(variant, key));

      return (
        tags.every((list) => list.length > 0) && new Set(tags.flat()).size === tags.flat().length
      );
    });

    return objects.length > 1 && tag
      ? {
          oneOf: variants.map((variant) =>
            values(variant, tag).length === 1
              ? { allOf: [variant], title: `${tag}=${String(values(variant, tag)[0])}` }
              : variant,
          ),
        }
      : { anyOf: variants };
  }

  return JSON.stringify(
    JSON.parse(contract, (_key, value: unknown) => {
      if (!isSchema(value)) {
        return value;
      }

      if (Array.isArray(value.enum) && value.enum.every((item) => item === null)) {
        return { nullable: true, type: ALWAYS_NULL };
      }

      const { anyOf, oneOf, ...schema } = value;
      const union = oneOf ?? anyOf;
      return Array.isArray(union) ? { ...schema, ...titled(union) } : value;
    }),
  );
}

function matters({ id, level }: ContractChange) {
  return HARMFUL.has(id) || (level === BREAKING && !READABLE.test(id));
}

/** Where in an answer a change is. */
function place({ operation: method, path, text }: ContractChange) {
  const status = /`(?<status>\d{3})`/u.exec(text)?.groups?.status;
  const property = text.split("`").find((_, index) => index % 2 === 1) ?? "";
  return { answer: `${method} ${path} ${status}`, property };
}

/** A field that's now always `null` can't break an app that already read `null` there; `became-nullable` tells when it didn't. */
function withoutEmptied(changes: ContractChange[]) {
  const emptied = changes
    .filter(
      ({ id, text }) =>
        id === "response-property-type-changed" && text.includes(`to \`${ALWAYS_NULL}\``),
    )
    .map((change) => place(change));

  return changes.filter((change) => {
    const { answer, property } = place(change);

    return (
      change.id === "response-property-became-nullable" ||
      !emptied.some(
        (empty) => empty.answer === answer && `${property}/`.startsWith(`${empty.property}/`),
      )
    );
  });
}

export function contractChanges({ current, released }: { current: string; released: string }) {
  const folder = mkdtempSync(join(tmpdir(), "zoonk-store-contract-"));

  try {
    const [before, after] = [released, current].map((contract, index) => {
      const path = join(folder, `${index}.json`);
      writeFileSync(path, comparable(contract));
      return path;
    });

    const cli = fileURLToPath(import.meta.resolve("@oasdiff/oasdiff/bin/oasdiff.js"));

    const output = execFileSync(
      process.execPath,
      [cli, "changelog", `${before}`, `${after}`, "--flatten-allof", "--format", "json"],
      { encoding: "utf8", maxBuffer: OUTPUT_LIMIT },
    );

    return withoutEmptied(
      changesSchema.parse(JSON.parse(output)).filter((change) => matters(change)),
    );
  } finally {
    rmSync(folder, { force: true, recursive: true });
  }
}

/** The words in an app's source, which tell the operations it calls: by generated name, or by an address it builds itself. */
export function sourceWords(source: string): Set<string> {
  return new Set(source.match(/[\w-]+/gu));
}

function callsByName(words: Set<string>, { operationId }: ContractChange) {
  return !operationId || words.has(operationId);
}

export function calls(words: Set<string>, change: ContractChange): boolean {
  const address = (change.path ?? "").split("/").filter((part) => part && !part.startsWith("{"));
  return callsByName(words, change) || address.every((part) => words.has(part));
}

/** The field a change is in: `stage` for `exam/oneOf[subschema #1: kind=exam]/stage/items`. */
function field(path: string) {
  const parts = path.replaceAll(/\w+Of\[[^\]]*\]/gu, "").split("/");
  return parts.findLast((part) => part && part !== "items") ?? path;
}

/**
 * What to look up in the release's code when the contract alone can't say what a change does there, or null when it breaks
 * the app. An iOS model with no fallback for a new value loses everything it's part of, up to the whole page.
 */
export function question(change: ContractChange): string | null {
  const { id, text } = change;
  const [, first = "", , second = ""] = text.split("`");

  if (id.endsWith("-one-of-added")) {
    return /subschema #\d+: (?<tag>[^,]+)/u.exec(first)?.groups?.tag ?? null;
  }

  if (id === "response-property-enum-value-added") {
    return `${field(second)}=${first}`;
  }

  if (id.startsWith("response-property-min-items-")) {
    return `${field(first)} minItems`;
  }

  if (id === "response-optional-property-removed") {
    return `${field(first)} removed`;
  }

  return /^api-(?:path-)?removed/u.test(id) ? REMOVED : null;
}

function git(...args: string[]) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: OUTPUT_LIMIT });
}

function fetchRelease(release: string) {
  const ref = `refs/tags/${release}`;

  if (git("tag", "--list", release).trim() === "") {
    // CI's checkout has two commits, so it asks for this one alone. In a full clone that would cut the history.
    const depth =
      git("rev-parse", "--is-shallow-repository").trim() === "true" ? ["--depth=1"] : [];

    git("fetch", "--quiet", "--no-tags", ...depth, "origin", `${ref}:${ref}`);
  }
}

function apps(builds: StoreBuilds) {
  return (["iOS", "Android"] as const).filter((app) => builds[app]);
}

function buildNames(builds: StoreBuilds) {
  return apps(builds)
    .map((app) => `${app} ${builds[app]}`)
    .join(" and ");
}

function operation({ operation: method, path }: ContractChange) {
  return `${method} ${path}`;
}

/** The shared contract as Android's client reads it, which is what v2.13.0 kept in a file of its own. */
function asClientReads(contract: string, text: string) {
  return contract === CONTRACT ? projectContract(text, "android") : text;
}

function problems(builds: StoreBuilds, current: string) {
  const { contract, handled, release } = builds;
  fetchRelease(release);

  const words = sourceWords(
    git("grep", "-h", "", release, "--", ...apps(builds).flatMap((app) => SOURCES[app])),
  );

  const released = asClientReads(contract, git("show", `${release}:${contract}`));

  const open = contractChanges({ current, released })
    .filter((change) => calls(words, change))
    .map((change) => ({
      // Common words can spell the address of an operation no app calls, so someone looks.
      asked: question(change) ?? (callsByName(words, change) ? null : "operation changed"),
      change,
      operation: operation(change),
    }))
    .filter(
      ({ asked, operation: name }) =>
        !handled.some((entry) => entry.change === asked && entry.operations.includes(name)),
    );

  const [broken = [], asking = []] = [true, false].map((breaks) =>
    open.filter(
      ({ asked, change }) =>
        breaks === (!asked || (asked === REMOVED && callsByName(words, change))),
    ),
  );

  return {
    broken: broken.map(({ change, operation: name }) => `${name}: ${change.text}`),
    questions: [...Map.groupBy(asking, ({ asked }) => asked)].map(([change, uses]) =>
      JSON.stringify({
        change,
        operations: [...new Set(uses.map((use) => use.operation))],
        why: "",
      }),
    ),
  };
}

function section(title: string, lines: string[], advice: string) {
  return lines.length > 0
    ? `${title}\n${lines.map((line) => `  ${line}`).join("\n")}\n${advice}\n\n`
    : "";
}

function report(builds: StoreBuilds, current: string): string {
  const { broken, questions } = problems(builds, current);
  const name = `${buildNames(builds)}, built from ${builds.release},`;

  return [
    section(
      `error: ${name} can't work with this API contract:`,
      broken,
      `Learners have these apps installed and we can't make them update. Keep every operation, field and value they use. For a feature you removed, answer "nothing" in the shape they know: null or an empty list. Add no mapping layer and no version switch. An operation may go once nothing in those builds leads to it, such as one behind a card for an answer that is now always null: record it under "handled" in ${BUILDS} as {"change": "${REMOVED}", "operations": ["GET /example"], "why": "what no longer leads there"}.`,
    ),
    section(
      `error: ${name} may lose something with this API contract:`,
      questions,
      `Read how that release's iOS and Android code handles each one (git grep <type> ${builds.release} -- apps/apple apps/android). An iOS model with no fallback for a new value fails its whole screen. Keep what they can't handle as it was. When both show something sensible, copy the line into "handled" in ${BUILDS} and say why.`,
    ),
  ].join("");
}

if (import.meta.main) {
  const [contract = CONTRACT] = process.argv.slice(2);
  const current = asClientReads(contract, readFileSync(resolve(ROOT, contract), "utf8"));
  const releases = buildsSchema.parse(JSON.parse(readFileSync(join(ROOT, BUILDS), "utf8")));
  const errors = releases.map((builds) => report(builds, current)).join("");

  if (errors) {
    process.stderr.write(`${errors}apps/api/AGENTS.md says when a build stops counting.\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(
      `The apps in the stores can read this API contract: ${releases.map((builds) => buildNames(builds)).join(", ")}.\n`,
    );
  }
}
