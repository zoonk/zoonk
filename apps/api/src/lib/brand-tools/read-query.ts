import { z } from "zod";

function readValue(type: unknown, value: string): unknown {
  if (type === "integer" || type === "number") {
    return value.trim() === "" ? value : Number(value);
  }

  return type === "boolean" && ["false", "true"].includes(value) ? value === "true" : value;
}

/** A query holds only text, so each value is read as the type its input asks for. */
export function readQuery(input: z.ZodObject, query: URLSearchParams): Record<string, unknown> {
  const { properties = {} } = z.toJSONSchema(input, { io: "input" });

  return Object.fromEntries(
    [...query].map(([name, value]) => {
      const property = properties[name];
      return [name, readValue(typeof property === "object" && property.type, value)];
    }),
  );
}
