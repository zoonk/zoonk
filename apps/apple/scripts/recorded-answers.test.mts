import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type Schema = {
  $ref?: string;
  additionalProperties?: Schema | boolean;
  allOf?: Schema[];
  items?: Schema;
  nullable?: boolean;
  properties?: Record<string, Schema>;
  required?: string[];
};

type Operation = {
  operationId: string;
  responses: Record<string, { content?: { "application/json"?: { schema?: Schema } } }>;
};

type Contract = {
  components: { schemas: Record<string, Schema> };
  paths: Record<string, Record<string, Operation>>;
};

type Recorded = { answers: { body?: { data?: unknown }; operation: string; status?: number }[] };

const apple = path.resolve(import.meta.dirname, "..");

function read<Content>(file: string): Content {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Both files are the repository's own.
  return JSON.parse(readFileSync(path.join(apple, file), "utf8")) as Content;
}

const { components, paths } = read<Contract>("../api/contract/schools-openapi.json");

const answers = new Map(
  Object.values(paths)
    .flatMap((methods) => Object.values(methods))
    .map(({ operationId, responses }) => [
      operationId,
      responses["200"]?.content?.["application/json"]?.schema?.properties?.data,
    ]),
);

/** Every field the contract requires that `value` lacks. A field that may be null can be left out. */
function lacking(value: unknown, schema: Schema | undefined, at: string): string[] {
  if (!schema || value === null || typeof value !== "object") {
    return [];
  }

  if (schema.$ref) {
    return lacking(value, components.schemas[path.basename(schema.$ref)], at);
  }

  if (Array.isArray(value)) {
    return value.flatMap((item, index) => lacking(item, schema.items, `${at}[${index}]`));
  }

  const fields = new Map(Object.entries(value));
  const known = schema.properties ?? {};

  const missing = (schema.required ?? []).filter(
    (name) => !fields.has(name) && !known[name]?.nullable,
  );

  return [
    ...missing.map((name) => `${at}.${name}`),
    ...(schema.allOf ?? []).flatMap((part) => lacking(value, part, at)),
    ...[...fields].flatMap(([name, field]) =>
      lacking(
        field,
        known[name] ??
          (typeof schema.additionalProperties === "object"
            ? schema.additionalProperties
            : undefined),
        `${at}.${name}`,
      ),
    ),
  ];
}

describe("the answers ZoonkSchoolUITests starts from", () => {
  it("have what the contract requires, or the app shows a page that didn't load", () => {
    const wrong = globSync("ZoonkSchoolUITests/*.json", { cwd: apple }).flatMap((file) =>
      read<Recorded>(file)
        .answers.filter(({ status = 200 }) => status === 200)
        .flatMap(({ body, operation }) =>
          answers.has(operation)
            ? lacking(body?.data, answers.get(operation), `${path.basename(file)} ${operation}`)
            : [`${path.basename(file)} ${operation} isn't in the contract`],
        ),
    );

    expect(wrong, "Record the answer again, or add the field").toStrictEqual([]);
  });
});
