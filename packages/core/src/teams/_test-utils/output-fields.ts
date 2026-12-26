import { z } from "zod";

type Json = z.core.JSONSchema.BaseSchema;

function join(path: string, key: string): string {
  return path ? `${path}.${key}` : key;
}

function listOf(schema: Json | boolean | undefined, path: string): string[] {
  if (typeof schema !== "object") {
    return [path];
  }

  const { additionalProperties, anyOf, items, oneOf, properties, type } = schema;
  const options = anyOf ?? oneOf;

  if (options) {
    return options.flatMap((option) => listOf(option, path));
  }

  if (type === "null") {
    return [];
  }

  if (properties && Object.keys(properties).length > 0) {
    return Object.entries(properties).flatMap(([key, value]) => listOf(value, join(path, key)));
  }

  if (items && !Array.isArray(items)) {
    return listOf(items, `${path}[]`);
  }

  return typeof additionalProperties === "object"
    ? listOf(additionalProperties, `${path}{}`)
    : [path];
}

/** Every place of an answer that can hold a value, such as `people[].name`. A record's keys are `{}`. */
export function listFields(output: z.ZodType): string[] {
  const schema = z.toJSONSchema(output, { io: "output", unrepresentable: "any" });
  return [...new Set(listOf(schema, ""))];
}

/** The same places, of what an answer really held. */
export function listFilled(value: unknown, path = ""): string[] {
  if (value === null || value === undefined) {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((one) => listFilled(one, `${path}[]`));
  }

  return value instanceof Date || typeof value !== "object"
    ? [path]
    : [
        path,
        ...Object.entries(value).flatMap(([key, one]) => [
          ...listFilled(one, join(path, key)),
          ...listFilled(one, `${path}{}`),
        ]),
      ];
}
