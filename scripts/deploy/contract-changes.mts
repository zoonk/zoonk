import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { PUSH_EVENTS, operationsIn, schemasIn } from "../../apps/api/contract/contract-parts.mts";
import { type Node, isObject } from "../../apps/api/contract/native-union-names.mts";
import {
  ANY,
  type Difference,
  ERROR_GONE,
  EVENT_TYPE,
  SCHEMA,
  changesSchema,
  question,
  quoted,
  statusOf,
} from "./contract-questions.mts";

const OUTPUT_LIMIT_MB = 256;
const OUTPUT_LIMIT = OUTPUT_LIMIT_MB * 1024 * 1024;

/** `asked` is what someone has to look up in the app's code, or null when the change breaks it. */
export type ContractChange = Difference & { asked: string | null };

const BREAKING = 3;

/** What every store build reads without trouble: a field it doesn't know and a looser limit, except a shorter list. */
const READABLE =
  /^response-(?!.*-min-items-).*(?:-property-added|-additional-properties-widened|-pattern-changed|-pattern-removed|-increased|-decreased|-unset)$/u;

/**
 * Changes oasdiff calls harmless: iOS fails on a success status or a content type it doesn't know, a renamed optional
 * field just vanishes, and an app that acts on one error (a 401 ends the session) does nothing for another in its place.
 */
const HARMFUL = new Set([
  ERROR_GONE,
  "response-media-type-name-changed",
  "response-media-type-name-specialized",
  "response-optional-property-removed",
  "response-success-status-added",
]);

/** A field typed only `null`, named so a change to it can be told from a change to a real type. */
const ALWAYS_NULL = "always-null";

const ANY_VARIANT = "x-any-variant";

function resolvedIn(schemas: Node, value: unknown): Node {
  if (!isObject(value)) {
    return {};
  }

  return typeof value.$ref === "string"
    ? resolvedIn(schemas, schemas[value.$ref.replace(SCHEMA, "")])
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

function eventContent(name: unknown) {
  return { [EVENT_TYPE]: { schema: { $ref: `${SCHEMA}${String(name)}` } } };
}

/**
 * OpenAPI types a stream as a string, so each one the build reads also answers with one of its events. Android opens
 * streams without the generated client, so none keeps the name that says who calls it.
 */
function showEvents(contract: Node, streams: Set<string>) {
  const events = streamedEvents(contract);

  for (const { operation } of operationsIn(contract)) {
    const { operationId, responses } = operation;

    if (typeof operationId === "string" && streams.has(operationId)) {
      const answer = isObject(responses) && isObject(responses["200"]) ? responses["200"] : null;

      if (answer && events.has(operationId)) {
        answer.content = {
          ...(isObject(answer.content) && answer.content),
          ...eventContent(events.get(operationId)),
        };
      }

      delete operation.operationId;
    }
  }

  const pushes = PUSH_EVENTS.filter((name) => name in schemasIn(contract)).map((name) => [
    `/push-notifications/${name}`,
    { get: { responses: { "200": { content: eventContent(name), description: "" } } } },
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
}): Node {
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

  const compared: unknown = JSON.parse(JSON.stringify(contract), (key, value: unknown) => {
    if (!isObject(value)) {
      return key === "deprecated" && value === true ? undefined : value;
    }

    if (Array.isArray(value.enum) && value.enum.every((item) => item === null)) {
      return { nullable: true, type: ALWAYS_NULL };
    }

    const { anyOf, oneOf, [ANY_VARIANT]: anyVariant, ...schema } = value;
    const union = oneOf ?? anyOf;
    return Array.isArray(union) ? { ...schema, ...titled(union, anyVariant === true) } : value;
  });

  return isObject(compared) ? compared : {};
}

/** Any operation can still fail with a 500, listed or not. */
function matters(change: Difference) {
  const { id, level } = change;

  return id === ERROR_GONE
    ? statusOf(change) !== "500"
    : HARMFUL.has(id) || (level === BREAKING && !READABLE.test(id));
}

/** Where in an answer a change is. */
function place(change: Difference) {
  const answer = `${change.operation} ${change.path} ${statusOf(change)}`;
  return { answer, property: quoted(change)[0] ?? "" };
}

/** A field that's now always `null` can't break an app that already read `null` there; `became-nullable` tells when it didn't. */
function withoutEmptied(changes: Difference[]) {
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
        await writeFile(path, JSON.stringify(comparable({ contract, streams, unknownValues })));
        return path;
      }),
    );

    const cli = fileURLToPath(import.meta.resolve("@oasdiff/oasdiff/bin/oasdiff.js"));

    const { stdout } = await promisify(execFile)(
      process.execPath,
      [cli, "changelog", ...paths, "--flatten-allof", "--format", "json"],
      { encoding: "utf8", maxBuffer: OUTPUT_LIMIT },
    );

    const changes = withoutEmptied(
      changesSchema.parse(JSON.parse(stdout)).filter((change) => matters(change)),
    );

    // Without the fields open to any value, which stand where a schema's name would be.
    const named =
      changes.length > 0 ? comparable({ contract: released, streams, unknownValues: [] }) : {};

    return changes
      .map((change): ContractChange => ({ ...change, asked: question(change, named) }))
      .filter(({ asked }) => !asked?.endsWith(ANY));
  } finally {
    await rm(folder, { force: true, recursive: true });
  }
}

/** The words in an app's source, which tell the operations it calls: by generated name, or by an address it builds itself. */
export function sourceWords(source: string): Set<string> {
  return new Set(source.match(/[\w-]+/gu));
}

export function callsByName(words: Set<string>, { operationId }: Pick<Difference, "operationId">) {
  return !operationId || words.has(operationId);
}

export function calls(
  words: Set<string>,
  change: Pick<Difference, "operationId" | "path">,
): boolean {
  const address = (change.path ?? "").split("/").filter((part) => part && !part.startsWith("{"));
  return callsByName(words, change) || address.every((part) => words.has(part));
}
