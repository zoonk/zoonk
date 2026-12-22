import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const CONTRACT = "apps/android/api/openapi.json";
const BUILDS = "apps/store-builds.json";
const OUTPUT_LIMIT_MB = 256;
const OUTPUT_LIMIT = OUTPUT_LIMIT_MB * 1024 * 1024;
const ROOT = resolve(import.meta.dirname, "../..");

/** The code that calls the API in each app. */
const SOURCES = {
  Android: [":(glob)apps/android/**/src/main/**/*.kt"],
  iOS: [":(glob)apps/apple/Zoonk/**/*.swift", ":(glob)apps/apple/ZoonkCore/Sources/**/*.swift"],
};

/** The builds that count, under the release both were built from. */
const buildsSchema = z.array(
  z.strictObject({
    Android: z.string().optional(),
    contract: z.string(),
    /** Each question the check asked (`stage=dayAfter`) and the operations where these builds were read to handle it. */
    handled: z.record(z.string(), z.array(z.string())),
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

      const { anyOf, oneOf, ...schema } = value;
      const union = oneOf ?? anyOf;
      return Array.isArray(union) ? { ...schema, ...titled(union) } : value;
    }),
  );
}

function matters({ id, level }: ContractChange) {
  return HARMFUL.has(id) || (level === BREAKING && !READABLE.test(id));
}

/** What may stop an app built from `released` from working with `current`. */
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

    return changesSchema.parse(JSON.parse(output)).filter((change) => matters(change));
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
export function question(change: ContractChange, words: Set<string>): string | null {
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

  return /^api-(?:path-)?removed/u.test(id) && !callsByName(words, change)
    ? "operation removed"
    : null;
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

function problems(builds: StoreBuilds, current: string) {
  const { contract, handled, release } = builds;
  fetchRelease(release);

  const words = sourceWords(
    git("grep", "-h", "", release, "--", ...apps(builds).flatMap((app) => SOURCES[app])),
  );

  const changes = contractChanges({ current, released: git("show", `${release}:${contract}`) })
    .filter((change) => calls(words, change))
    .map((change) => ({
      asked: question(change, words),
      line: `${operation(change)}: ${change.text}`,
      operation: operation(change),
    }));

  const open = changes.filter(
    ({ asked, operation: name }) => asked && !handled[asked]?.includes(name),
  );

  return {
    broken: changes.filter(({ asked }) => !asked).map(({ line }) => line),
    questions: [...Map.groupBy(open, ({ asked }) => asked)].map(
      ([asked, uses]) =>
        `${JSON.stringify(asked)}: ${JSON.stringify([...new Set(uses.map((use) => use.operation))])}`,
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
      'Learners have these apps installed and we can\'t make them update. Keep every operation, field and value they use. For a feature you removed, answer "nothing" in the shape they know: null or an empty list. Add no mapping layer and no version switch.',
    ),
    section(
      `error: ${name} may lose something with this API contract:`,
      questions,
      `Read how that release's iOS and Android code handles each one (git grep <type> ${builds.release} -- apps/apple apps/android). An iOS model with no fallback for a new value fails its whole screen. Keep what they can't handle as it was. When both show something sensible, copy the line into "handled" in ${BUILDS}.`,
    ),
  ].join("");
}

if (import.meta.main) {
  const [contract = CONTRACT] = process.argv.slice(2);
  const current = readFileSync(resolve(ROOT, contract), "utf8");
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
