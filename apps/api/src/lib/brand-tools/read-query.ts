import { type z } from "zod";
import { readInputFields } from "./input-fields";

function readValue(type: unknown, value: string): unknown {
  if (type === "integer") {
    return value.trim() === "" ? value : Number(value);
  }

  return type === "boolean" && ["false", "true"].includes(value) ? value === "true" : value;
}

/** A query holds only text, so each value is read as the type its input asks for. */
export function readQuery(input: z.ZodObject, query: URLSearchParams): Record<string, unknown> {
  const types = new Map(readInputFields(input).map(({ name, schema }) => [name, schema.type]));

  return Object.fromEntries(
    [...query].map(([name, value]) => [name, readValue(types.get(name), value)]),
  );
}
