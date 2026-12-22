import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { z } from "zod";
import { PUSH_EVENTS, operationsIn, schemasIn } from "../../apps/api/contract/contract-parts.mts";
import { type Node, isObject } from "../../apps/api/contract/native-union-names.mts";

const OUTPUT_LIMIT_MB = 256;
const OUTPUT_LIMIT = OUTPUT_LIMIT_MB * 1024 * 1024;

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

export const REMOVED = "operation removed";

/** A field typed only `null`, named so a change to it can be told from a change to a real type. */
const ALWAYS_NULL = "always-null";

/** Marks the values and variants of a field the app was shown to handle whatever it holds. */
const ANY = " (any value)";
const ANY_VARIANT = "x-any-variant";

function resolvedIn(schemas: Node, value: unknown): Node {
  if (!isObject(value)) {
    return {};
  }

  return typeof value.$ref === "string"
    ? resolvedIn(schemas, schemas[value.$ref.replace("#/components/schemas/", "")])
    : value;
}

function openToAny(schemas: Node, value: unknown): Node {
  const schema = resolvedIn(schemas, value);

  return {
    ...schema,
    ...(Array.isArray(schema.enum) && {
      enum: schema.enum.map((item: unknown) => (typeof item === "string" ? item + ANY : item)),
    }),
    ...((schema.oneOf ?? schema.anyOf) !== undefined && { [ANY_VARIANT]: true }),
    ...(isObject(schema.items) && { items: openToAny(schemas, schema.items) }),
    ...(isObject(schema.additionalProperties) && {
      additionalProperties: openToAny(schemas, schema.additionalProperties),
    }),
    ...(Array.isArray(schema.allOf) && {
      allOf: schema.allOf.map((part: unknown) => openToAny(schemas, part)),
    }),
  };
}

/** `value` with what's at `path` open to any value, or undefined when it has no such field. */
function openAt(schemas: Node, value: unknown, path: string[]): Node | undefined {
  if (path.length === 0) {
    return openToAny(schemas, value);
  }

  const schema = resolvedIn(schemas, value);
  const [key = "", ...rest] = path;
  const { properties } = schema;

  if (isObject(properties) && properties[key] !== undefined) {
    const opened = openAt(schemas, properties[key], rest);
    return opened && { ...schema, properties: { ...properties, [key]: opened } };
  }

  for (const inner of ["items", "additionalProperties"]) {
    const opened = isObject(schema[inner]) ? openAt(schemas, schema[inner], path) : undefined;

    if (opened) {
      return { ...schema, [inner]: opened };
    }
  }

  for (const list of ["allOf", "anyOf", "oneOf"]) {
    const parts: unknown[] = Array.isArray(schema[list]) ? schema[list] : [];
    const opened = parts.map((part) => openAt(schemas, part, path));

    if (opened.some(Boolean)) {
      return { ...schema, [list]: parts.map((part, index) => opened[index] ?? part) };
    }
  }

  return undefined;
}

/**
 * `unknownValues` names a union (`TutorToolOffer`) or a field, through any lists on the way (`Checkpoint.questions.format`).
 * Returns the names the contract doesn't have.
 */
export function markUnknownValues(contract: Node, unknownValues: string[]): string[] {
  const schemas = schemasIn(contract);

  return unknownValues.filter((entry) => {
    const [name = "", ...path] = entry.split(".");
    const opened = isObject(schemas[name]) ? openAt(schemas, schemas[name], path) : undefined;

    if (opened) {
      schemas[name] = opened;
    }

    return !opened;
  });
}

/** The operations of `contract` that stream events, with the schema of one. */
function streamedEvents(contract: Node): Map<string, unknown> {
  return new Map(
    operationsIn(contract).flatMap(({ operation }) =>
      typeof operation.operationId === "string" && typeof operation["x-events"] === "string"
        ? [[operation.operationId, operation["x-events"]]]
        : [],
    ),
  );
}

function answerWith(name: unknown) {
  return {
    "200": {
      content: { "application/json": { schema: { $ref: `#/components/schemas/${String(name)}` } } },
      description: "",
    },
  };
}

/**
 * OpenAPI types a stream as a string, so each one the build reads answers with one of its events
 * instead. Android opens streams without the generated client, so none keeps the name that says who calls it.
 */
function showEvents(contract: Node, streams: Set<string>) {
  const events = streamedEvents(contract);

  for (const { operation } of operationsIn(contract)) {
    const { operationId, responses } = operation;

    if (typeof operationId === "string" && streams.has(operationId) && events.has(operationId)) {
      operation.responses = {
        ...(isObject(responses) && responses),
        ...answerWith(events.get(operationId)),
      };

      delete operation.operationId;
    }
  }

  const pushes = PUSH_EVENTS.filter((name) => name in schemasIn(contract)).map((name) => [
    `/push-notifications/${name}`,
    { get: { responses: answerWith(name) } },
  ]);

  contract.paths = {
    ...(isObject(contract.paths) && contract.paths),
    ...Object.fromEntries(pushes),
  };
}

/**
 * oasdiff pairs a union's variants by title, else by schema name, so a renamed schema would hide what changed inside it.
 * This titles each variant with its tag (`kind=choice`) and leaves out the generators' fallback variant, which the API never sends.
 */
function comparable({
  contract: source,
  streams,
  unknownValues,
}: {
  contract: Node;
  streams: Set<string>;
  unknownValues: string[];
}): string {
  const contract = structuredClone(source);
  markUnknownValues(contract, unknownValues);
  showEvents(contract, streams);
  const schemas = schemasIn(contract);

  function fields(variant: unknown): Node {
    const { properties } = resolvedIn(schemas, variant);
    return isObject(properties) ? properties : {};
  }

  function values(variant: unknown, key: string): unknown[] {
    const list = resolvedIn(schemas, fields(variant)[key]).enum;
    return Array.isArray(list) ? list : [];
  }

  function titled(union: unknown[], anyVariant: boolean): Node {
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
              ? {
                  allOf: [variant],
                  title: `${tag}=${String(values(variant, tag)[0])}${anyVariant ? ANY : ""}`,
                }
              : variant,
          ),
        }
      : { anyOf: variants };
  }

  return JSON.stringify(
    JSON.parse(JSON.stringify(contract), (key, value: unknown) => {
      if (!isObject(value)) {
        return key === "deprecated" && value === true ? undefined : value;
      }

      if (Array.isArray(value.enum) && value.enum.every((item) => item === null)) {
        return { nullable: true, type: ALWAYS_NULL };
      }

      const { anyOf, oneOf, [ANY_VARIANT]: anyVariant, ...schema } = value;
      const union = oneOf ?? anyOf;
      return Array.isArray(union) ? { ...schema, ...titled(union, anyVariant === true) } : value;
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

/** What changed from the contract a build reads (`released`) that could reach its learner. */
export async function contractChanges({
  current,
  released,
  unknownValues = [],
}: {
  current: Node;
  released: Node;
  unknownValues?: string[];
}) {
  const folder = await mkdtemp(join(tmpdir(), "zoonk-store-contract-"));
  const streams = new Set(streamedEvents(released).keys());

  try {
    const paths = await Promise.all(
      [released, current].map(async (contract, index) => {
        const path = join(folder, `${index}.json`);
        await writeFile(path, comparable({ contract, streams, unknownValues }));
        return path;
      }),
    );

    const cli = fileURLToPath(import.meta.resolve("@oasdiff/oasdiff/bin/oasdiff.js"));

    const { stdout } = await promisify(execFile)(
      process.execPath,
      [cli, "changelog", ...paths, "--flatten-allof", "--format", "json"],
      { encoding: "utf8", maxBuffer: OUTPUT_LIMIT },
    );

    return withoutEmptied(
      changesSchema.parse(JSON.parse(stdout)).filter((change) => matters(change)),
    ).filter((change) => !question(change)?.endsWith(ANY));
  } finally {
    await rm(folder, { force: true, recursive: true });
  }
}

/** The words in an app's source, which tell the operations it calls: by generated name, or by an address it builds itself. */
export function sourceWords(source: string): Set<string> {
  return new Set(source.match(/[\w-]+/gu));
}

export function callsByName(words: Set<string>, { operationId }: ContractChange) {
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
