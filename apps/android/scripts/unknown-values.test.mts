import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import { CONTRACT_PATH, projectContract } from "../../api/contract/project.mts";

/**
 * Every enum and union the API answers with, and what this app does with a value newer than the build.
 *
 * `unknown-values.json` lists the ones a test feeds an unknown value and checks what the screen gets. The API's contract check
 * reads it at each build's tag and stops asking about new values there, so an entry without its test would let a change through
 * that shows learners something wrong. Everything else is in `unknown-values-asked.json`, under why the check keeps asking.
 */
const ROOT = path.resolve(import.meta.dirname, "..");

const FALLBACK_TAG = "__unknown_api_union_tag__";
const VARIANTS = ["oneOf", "anyOf"] as const;

type Schema = Record<string, unknown>;

function read(file: string): unknown {
  return JSON.parse(readFileSync(path.join(ROOT, file), "utf8"));
}

function isSchema(value: unknown): value is Schema {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** An object's own values, or none where the contract has something else there. */
function within(value: unknown, ...keys: string[]): Schema {
  const inner = keys.reduce<unknown>((at, key) => (isSchema(at) ? at[key] : null), value);
  return isSchema(inner) ? inner : {};
}

const contract: unknown = JSON.parse(
  projectContract(readFileSync(CONTRACT_PATH, "utf8"), "android"),
);

const schemas = within(contract, "components", "schemas");

function named(reference: unknown) {
  return typeof reference === "string" ? reference.replace("#/components/schemas/", "") : null;
}

function component(name: string): Schema {
  return within(schemas, name);
}

function isChoice(schema: Schema) {
  return list(schema.enum).filter((value) => value !== null).length > 1;
}

/** Words the API can add to. One with a single word so far is decided only when a list names it: the check asks until then. */
function isEnum(schema: Schema) {
  return (
    isChoice(schema) ||
    (list(schema.enum).some((value) => typeof value === "string") && !schema["x-zoonk-closed-enum"])
  );
}

/** The variant the generators fall back to for a tag newer than the build, which the API never sends. */
function isFallback(variant: unknown): boolean {
  const name = isSchema(variant) ? named(variant.$ref) : null;
  const schema = name ? component(name) : variant;

  return Object.values(within(schema, "properties")).some((property) =>
    list(within(property).enum).includes(FALLBACK_TAG),
  );
}

/** What one schema holds itself: its enums and unions by path, as Kotlin's `unknownValue` names them, and the schemas it refers to. */
function contents(
  schema: unknown,
  owner: string,
): { fields: string[]; refers: string[]; singles: string[] } {
  const fields = new Set<string>();
  const singles = new Set<string>();
  const refers = new Set<string>();

  function walk(value: unknown, at: string) {
    if (!isSchema(value)) {
      return;
    }

    const reference = named(value.$ref);

    if (reference) {
      if (isEnum(component(reference))) {
        (isChoice(component(reference)) ? fields : singles).add(at);
      } else {
        refers.add(reference);
      }

      return;
    }

    if (isEnum(value)) {
      (isChoice(value) ? fields : singles).add(at);
    }

    for (const variants of VARIANTS.map((key) => list(value[key]))) {
      if (variants.some((variant) => isFallback(variant))) {
        fields.add(at);
      }

      for (const variant of variants.filter((item) => !isFallback(item))) {
        walk(variant, at);
      }
    }

    for (const part of list(value.allOf)) {
      walk(part, at);
    }

    for (const [key, property] of Object.entries(within(value, "properties"))) {
      walk(property, `${at}.${key}`);
    }

    walk(value.items, at);
    walk(value.additionalProperties, at);
  }

  walk(schema, owner);
  return { fields: [...fields], refers: [...refers], singles: [...singles] };
}

/** The schemas `from` leads to, itself included, without going into `except`. */
function reached(from: string[], except = new Set<string>()): Set<string> {
  const seen = new Set<string>();
  const left = from.filter((name) => !except.has(name));

  for (let name = left.pop(); name !== undefined; name = left.pop()) {
    if (!seen.has(name)) {
      seen.add(name);

      left.push(
        ...contents(component(name), name).refers.filter((reference) => !except.has(reference)),
      );
    }
  }

  return seen;
}

function answers(): string[] {
  return Object.values(within(contract, "paths"))
    .flatMap((methods) => Object.values(within(methods)))
    .flatMap((operation) => Object.values(within(operation, "responses")))
    .flatMap((response) => Object.values(within(response, "content")))
    .flatMap((body) => contents(within(body, "schema"), "").refers);
}

function fieldsOf(names: Iterable<string>): string[] {
  return [...names].flatMap((name) => contents(component(name), name).fields);
}

function tests(): string {
  return execFileSync(
    "git",
    ["grep", "-h", "--untracked", "", "--", ":(glob)**/src/test/**/*.kt"],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
  );
}

function calls(source: string, pattern: RegExp): string[] {
  return [...source.matchAll(pattern)].map(([, name = ""]) => name);
}

/** What the tests feed: one field, or everything inside a schema, unless something outside it reads that part too. */
function proven(): string[] {
  const source = tests();
  const single = calls(source, /unknown(?:Value|Answer)(?:<[^(]*>)?\(\s*"(?<field>[\w.]+)"/gu);
  const whole = calls(source, /unknownValuesInside\(\s*"(?<schema>\w+)"/gu);
  const elsewhere = reached(answers(), new Set(whole));
  const inside = [...reached(whole)].filter((name) => !elsewhere.has(name));

  return [...new Set([...single, ...fieldsOf(inside)])].toSorted();
}

const all = new Set(fieldsOf(reached(answers())));
const singles = [...reached(answers())].flatMap((name) => contents(component(name), name).singles);
const known = new Set([...all, ...singles]);
const handled = list(read("unknown-values.json")).map(String);

const asked = Object.values(within(read("unknown-values-asked.json"))).map((fields) =>
  list(fields).map(String),
);

const askedFields = asked.flat();

describe("values newer than the build", () => {
  it("lists as handled exactly the fields a test feeds an unknown value", () => {
    assert.deepEqual(
      handled,
      proven(),
      "unknown-values.json isn't what the tests prove. Add a field only with a test that feeds it with unknownValue(…) and checks what the screen gets; take out one whose test is gone.",
    );
  });

  it("says of every other enum and union why the contract check keeps asking", () => {
    const listed = new Set([...handled, ...askedFields]);
    const missing = [...all].filter((field) => !listed.has(field)).toSorted();

    assert.deepEqual(
      missing,
      [],
      "The API has an enum or a union this app hasn't decided about. Check what its screen does with a value it doesn't know: an unknown row is skipped, an unknown detail left out. Prove it with unknownValue(…) and add it to unknown-values.json, or add it to unknown-values-asked.json under why someone has to look at each new value.",
    );
  });

  it("lists no field twice and none the API no longer has", () => {
    const listed = [...handled, ...askedFields];
    const twice = listed.filter((field, index) => listed.indexOf(field) !== index);
    const gone = listed.filter((field) => !known.has(field));

    assert.deepEqual({ gone, twice }, { gone: [], twice: [] });
  });

  it("keeps each list sorted", () => {
    for (const fields of [handled, ...asked]) {
      assert.deepEqual(fields, fields.toSorted());
    }
  });
});
