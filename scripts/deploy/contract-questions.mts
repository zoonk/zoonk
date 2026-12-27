import { z } from "zod";
import { schemasIn } from "../../apps/api/contract/contract-parts.mts";
import { type Node, isObject } from "../../apps/api/contract/native-union-names.mts";

export const SCHEMA = "#/components/schemas/";

export const REMOVED = "operation removed";
export const ERROR_GONE = "response-non-success-status-removed";

/** Marks the values and variants of a field the app was shown to handle whatever it holds. */
export const ANY = " (any value)";

/** Not a type the API answers with, so nothing it does answer with can stand in for it. */
export const EVENT_TYPE = "application/vnd.zoonk.event+json";

export const changesSchema = z.array(
  z.object({
    id: z.string(),
    level: z.number(),
    operation: z.string().optional(),
    operationId: z.string().optional(),
    path: z.string().optional(),
    text: z.string(),
  }),
);

export type Difference = z.infer<typeof changesSchema>[number];

/** What changed, without the other places that share its schema. */
export function plainText({ text }: Pick<Difference, "text">): string {
  return text.replace(/ \(shared schema: .*\)$/u, "");
}

/** The names in a change's text, in order: a field's path, a new value, a status. */
export function quoted(change: Difference): string[] {
  return plainText(change)
    .split("`")
    .filter((_, index) => index % 2 === 1);
}

export function statusOf(change: Difference) {
  return quoted(change).findLast((name) => /^\d{3}$/u.test(name)) ?? "";
}

function inside(value: unknown, key: string): unknown {
  return isObject(value) ? value[key] : undefined;
}

type Place = { name: string; schema: Node };

/** What `value` is, under the name of the schema it uses, or under `name` when it has none. */
function placeOf(contract: Node, value: unknown, name: string): Place {
  const schema = isObject(value) ? value : {};
  const parts: unknown[] = Array.isArray(schema.allOf) ? schema.allOf : [];

  if (typeof schema.$ref === "string") {
    const used = schema.$ref.replace(SCHEMA, "");
    return placeOf(contract, schemasIn(contract)[used], used);
  }

  return parts.length === 1 ? placeOf(contract, parts[0], name) : { name, schema };
}

/** The next step of a path: a union's variant (`oneOf[subschema #4: kind=choice]`), a field, or what a list holds. */
function step(contract: Node, { name, schema }: Place, part: string): Place {
  const [, list, variant = ""] = /^(?<list>\w+Of)\[(?<variant>.*)\]$/u.exec(part) ?? [];

  if (list) {
    const [moved = ""] = variant.split(" -> ");
    const title = moved.replace(/^subschema #\d+: /u, "").replace(ANY, "");
    const variants: unknown[] = Array.isArray(schema[list]) ? schema[list] : [];

    const found = variants.find(
      (item) => isObject(item) && [item.title, item.$ref].includes(title),
    );

    return placeOf(contract, found, `${name}[${title.replace(SCHEMA, "")}]`);
  }

  const { [part]: inner, properties } = schema;

  return isObject(inner) && !(isObject(properties) && part in properties)
    ? placeOf(contract, inner, name)
    : placeOf(contract, isObject(properties) && properties[part], `${name}.${part}`);
}

/**
 * Names what's at `path` in an answer from its nearest named schema, as `unknown-values.json` does, with the variants on
 * the way: `Step[kind=activity].content[template=balance].fields.hints`. Every operation that sends it says the same, and
 * `contract` is the one the build reads, so the name never changes.
 */
function nameAt({ change, contract, path }: { change: Difference; contract: Node; path: string }) {
  const { operation = "", path: address = "" } = change;
  const answer = ["paths", address, operation.toLowerCase(), "responses", statusOf(change)];
  const content = [...answer, "content"].reduce<unknown>((at, key) => inside(at, key), contract);
  const [plain] = Object.values(isObject(content) ? content : {});
  const media = inside(content, EVENT_TYPE) ?? plain;

  return (path.match(/[^/[]+(?:\[[^\]]*\])?/gu) ?? []).reduce(
    (place, part) => step(contract, place, part),
    placeOf(contract, inside(media, "schema"), ""),
  ).name;
}

/** What a request no longer takes, or now needs, which only breaks an app that still sends it the old way. */
function requestQuestion(change: Difference): string | null {
  const { id } = change;
  const [first = "", second = ""] = quoted(change);

  if (id === "request-body-became-required") {
    return "request body became required";
  }

  if (id === "request-property-max-items-set") {
    return `request ${first.split("/").at(-1)} maxItems ${second}`;
  }

  if (id === "request-property-one-of-removed") {
    const tags = first.replaceAll(/subschema #\d+: /gu, "");
    return `request ${second.split("/").at(-1)} ${tags} removed`;
  }

  return id === "request-property-removed" ? `request ${first.split("/").at(-1)} removed` : null;
}

/**
 * What to look up in the release's code when the contract alone can't say what a change does there, or null when it
 * breaks the app. An iOS model with no fallback for a new value loses everything it's part of, up to the whole page.
 */
export function question(change: Difference, contract: Node): string | null {
  const { id } = change;
  const [first = "", second = ""] = quoted(change);

  if (id.endsWith("-one-of-added")) {
    const tag = /subschema #\d+: (?<tag>[^,]+)/u.exec(first)?.groups?.tag;
    const path = id.startsWith("response-body-") ? "" : second;
    return tag ? `${nameAt({ change, contract, path })} ${tag}` : null;
  }

  if (id === "response-property-enum-value-added") {
    return `${nameAt({ change, contract, path: second })}=${first}`;
  }

  if (id.startsWith("response-property-min-items-")) {
    return `${nameAt({ change, contract, path: first })} minItems`;
  }

  if (id === "response-optional-property-removed") {
    const [, path = "", name = first] = /^(?<path>.*)\/(?<name>[^/]+)$/u.exec(first) ?? [];
    return `${nameAt({ change, contract, path })}.${name} removed`;
  }

  if (id === ERROR_GONE) {
    return `${statusOf(change)} removed`;
  }

  if (id.startsWith("request-")) {
    return requestQuestion(change);
  }

  return /^api-(?:path-)?removed/u.test(id) ? REMOVED : null;
}
