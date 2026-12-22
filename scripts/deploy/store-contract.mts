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
  Android: ":(glob)apps/android/**/src/main/**/*.kt",
  iOS: ":(glob)apps/apple/Zoonk*/**/*.swift",
};

/** The builds that count, under the release both were built from. */
const buildsSchema = z.array(
  z.strictObject({
    Android: z.string().optional(),
    contract: z.string(),
    /** Values and variants added since, such as `stage=dayAfter`, that someone saw these builds read without losing a screen. */
    handledValues: z.array(z.string()),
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

/** What every store build reads without trouble: a field it doesn't know and a looser limit. */
const READABLE =
  /^response-.*(?:-property-added|-additional-properties-widened|-pattern-changed|-pattern-removed|-increased|-decreased|-unset)$/u;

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
            objects.includes(variant)
              ? { allOf: [variant], title: `${tag}=${values(variant, tag).join("|")}` }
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

function unreadable({ id, level }: ContractChange) {
  return level === BREAKING && !READABLE.test(id);
}

/** What an app built from `released` can't read in answers to `current`, or sends that `current` refuses. */
export function breakingChanges({ current, released }: { current: string; released: string }) {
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
      [cli, "breaking", `${before}`, `${after}`, "--flatten-allof", "--format", "json"],
      { encoding: "utf8", maxBuffer: OUTPUT_LIMIT },
    );

    return changesSchema.parse(JSON.parse(output)).filter((change) => unreadable(change));
  } finally {
    rmSync(folder, { force: true, recursive: true });
  }
}

/**
 * The values or tagged variants an answer gained, such as `stage=dayAfter`. How a build reads one it doesn't know depends on
 * the screen: an iOS model with no fallback for it loses everything it's part of, up to the whole page.
 */
export function newValues({ id, text }: ContractChange): string[] {
  if (id.endsWith("-one-of-added")) {
    const [, added = ""] = text.split("`");
    return Array.from(added.matchAll(/subschema #\d+: (?<tag>[^,]+)/gu), (match) => match[1] ?? "");
  }

  const added =
    /^added the new `(?<value>[^`]*)` enum value to the `(?:[^`]*\/)?(?<field>[^`/]+)` response/u.exec(
      text,
    );

  return added?.groups ? [`${added.groups.field}=${added.groups.value}`] : [];
}

/** Whether an app's source calls the operation a change is in, by its generated name or its address. */
export function calls(source: string, { operationId, path }: ContractChange): boolean {
  if (!operationId || !path) {
    return true;
  }

  const address = path.slice(1).replaceAll(/\{[^}]+\}/gu, '[^"/]+');
  return new RegExp(`\\b${operationId}\\b|${address}`, "u").test(source);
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

function names(builds: StoreBuilds) {
  return apps(builds)
    .map((app) => `${app} ${builds[app]}`)
    .join(" and ");
}

function operation({ operation: method, path }: ContractChange) {
  return `${method} ${path}`;
}

function problems(builds: StoreBuilds, current: string) {
  const { contract, handledValues, release } = builds;
  fetchRelease(release);
  const changes = breakingChanges({ current, released: git("show", `${release}:${contract}`) });

  if (changes.length === 0) {
    return { broken: [], unseen: [] };
  }

  const source = git("grep", "-h", "", release, "--", ...apps(builds).map((app) => SOURCES[app]));
  const called = changes.filter((change) => calls(source, change));

  const values = called.flatMap((change) =>
    newValues(change).map((value) => ({ operation: operation(change), value })),
  );

  return {
    broken: called
      .filter((change) => newValues(change).length === 0)
      .map((change) => `${operation(change)}: ${change.text}`),
    unseen: [...Map.groupBy(values, ({ value }) => value)]
      .filter(([value]) => !handledValues.includes(value))
      .map(
        ([value, uses]) =>
          `${value} in ${[...new Set(uses.map((use) => use.operation))].join(", ")}`,
      ),
  };
}

function section(title: string, lines: string[], advice: string) {
  return lines.length > 0
    ? `${title}\n${lines.map((line) => `  ${line}`).join("\n")}\n${advice}\n\n`
    : "";
}

function report(builds: StoreBuilds, current: string): string {
  const { broken, unseen } = problems(builds, current);
  const name = `${names(builds)}, built from ${builds.release},`;

  return [
    section(
      `error: ${name} can't work with this API contract:`,
      broken,
      'Learners have these apps installed and we can\'t make them update. Keep every operation, field and value they use. For a feature you removed, answer "nothing" in the shape they know: null or an empty list. Add no mapping layer and no version switch.',
    ),
    section(
      `error: ${name} don't know these new values:`,
      unseen,
      `Read how that release's iOS and Android code handles each one (git grep <type> ${builds.release} -- apps/apple apps/android): an iOS model with no fallback fails the whole screen. Keep a value they can't read out of their answers. When they show something sensible, add it to handledValues in ${BUILDS}.`,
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
      `The apps in the stores can read this API contract: ${releases.map((builds) => names(builds)).join(", ")}.\n`,
    );
  }
}
