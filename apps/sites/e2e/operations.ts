import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const METHODS = ["delete", "get", "patch", "post", "put"] as const;

type Schema = {
  $ref?: string;
  anyOf?: Schema[];
  const?: unknown;
  enum?: unknown[];
  format?: string;
  items?: Schema;
  minimum?: number;
  minItems?: number;
  oneOf?: Schema[];
  properties?: Record<string, Schema>;
  required?: string[];
  type?: string | string[];
};

type Parameter = { in: string; name: string; required?: boolean; schema: Schema };

export type Operation = { body?: Schema; method: string; path: string; query: Parameter[] };

type Document = {
  components: { schemas: Record<string, Schema> };
  paths: Record<
    string,
    Partial<
      Record<
        (typeof METHODS)[number],
        { parameters?: Parameter[]; requestBody?: { content: Record<string, { schema?: Schema }> } }
      >
    >
  >;
};

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The API generates and checks this document; the test reads only its shape.
const document = JSON.parse(
  readFileSync(join(process.cwd(), "../api/contract/openapi.json"), "utf8"),
) as Document;

/** Every operation the API publishes, so a new one is covered the day it's added. */
export const operations: Operation[] = Object.entries(document.paths).flatMap(([path, item]) =>
  METHODS.flatMap((method) => {
    const operation = item[method];

    return operation
      ? [
          {
            body: operation.requestBody?.content["application/json"]?.schema,
            method,
            path,
            query: (operation.parameters ?? []).filter((parameter) => parameter.in === "query"),
          },
        ]
      : [];
  }),
);

export type Ids = Record<string, string[]>;

function toText({ ids, name, schema }: { ids: Ids; name?: string; schema: Schema }): string {
  const outside = name === "language" ? "en" : ids[name ?? ""]?.[0];

  const samples: Record<string, string> = {
    date: "2030-01-01",
    "date-time": "2030-01-01T00:00:00.000Z",
    uuid: randomUUID(),
  };

  return outside ?? samples[schema.format ?? ""] ?? "a";
}

function toFields({ ids, schema }: { ids: Ids; schema: Schema }) {
  const fields = Object.entries(schema.properties ?? {}).filter(
    ([field]) => schema.required?.includes(field) || ids[field]?.length,
  );

  return Object.fromEntries(
    fields.map(([name, value]) => [name, toBody({ ids, name, schema: value })]),
  );
}

/** One of several shapes, or a named one; null for a shape written in place. */
function findShape({ $ref, anyOf, oneOf }: Schema): Schema | null {
  const name = $ref?.split("/").at(-1);
  const [option] = anyOf ?? oneOf ?? [];
  return (name && document.components.schemas[name]) || option || null;
}

/** The smallest body an operation reads, naming what's in `ids` wherever it takes such an id. */
export function toBody({
  ids,
  name,
  schema,
}: {
  ids: Ids;
  name?: string;
  schema: Schema;
}): unknown {
  const shape = findShape(schema);

  if (shape) {
    return toBody({ ids, name, schema: shape });
  }

  if (schema.const !== undefined || schema.enum) {
    return schema.const ?? schema.enum?.[0];
  }

  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;

  if (type === "object") {
    return toFields({ ids, schema });
  }

  if (type === "array") {
    return schema.minItems
      ? [toBody({ ids, name: name?.replace(/s$/u, ""), schema: schema.items ?? {} })]
      : [];
  }

  if (type === "number" || type === "integer") {
    return schema.minimum ?? 1;
  }

  return type === "boolean" || toText({ ids, name, schema });
}

export function getPathNames({ path }: Pick<Operation, "path">): string[] {
  return [...path.matchAll(/\{(?<name>\w+)\}/gu)].flatMap(({ groups }) => groups?.name ?? []);
}

/** The operation's address with every mix of what `ids` holds in its places, and what it can ask of them. */
export function listAddresses({ ids, operation }: { ids: Ids; operation: Operation }): string[] {
  const paths = getPathNames(operation).reduce<string[]>(
    (addresses, name) => {
      const known = ids[name]?.length ? ids[name] : [name === "section" ? "0" : randomUUID()];
      return addresses.flatMap((address) => known.map((id) => address.replace(`{${name}}`, id)));
    },
    [operation.path],
  );

  const query = new URLSearchParams(
    operation.query
      .filter(({ name, required }) => required || ids[name]?.length)
      .map(({ name, schema }) => [name, String(toBody({ ids, name, schema }))]),
  );

  return paths.map((path) => (query.size > 0 ? `${path}?${query.toString()}` : path));
}
