import { type z } from "zod";

type Schema = z.core.JSONSchema.BaseSchema;

const INDENT = "  ";

function toLiteral(value: unknown): string {
  return JSON.stringify(value);
}

/** Zod gives a whole number without limits the ones JavaScript has. */
function toRange({ maximum, minimum }: Schema): string {
  return minimum !== undefined && maximum !== undefined && maximum < Number.MAX_SAFE_INTEGER
    ? ` ${minimum} to ${maximum}`
    : "";
}

function isSchema(value: unknown): value is Schema {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function describe({ description, items }: Schema): string[] {
  return [description, isSchema(items) ? items.description : undefined].filter(
    (about) => about !== undefined,
  );
}

/** One `// about` line ahead of what it's about, so a value's own lines stay whole. */
function toField({
  indent,
  isRequired,
  name,
  schema,
}: {
  indent: string;
  isRequired: boolean;
  name: string;
  schema: Schema;
}): string {
  const about = describe(schema)
    .map((line) => `${indent}// ${line}\n`)
    .join("");

  return `${about}${indent}${name}${isRequired ? "" : "?"}: ${toShape(schema, indent)}`;
}

function toObject(schema: Schema, indent: string): string {
  const inner = indent + INDENT;

  const fields = Object.entries(schema.properties ?? {}).flatMap(([name, field]) =>
    isSchema(field)
      ? [
          toField({
            indent: inner,
            isRequired: schema.required?.includes(name) ?? false,
            name,
            schema: field,
          }),
        ]
      : [],
  );

  const rest = isSchema(schema.additionalProperties) ? [`${inner}…`] : [];
  return `{\n${[...fields, ...rest].join(",\n")}\n${indent}}`;
}

/** A request as somebody writes it, from its schema: what each field is called, what it holds and what may be left out. */
export function toShape(schema: Schema, indent = ""): string {
  if (schema.$ref) {
    throw new Error(
      `The command line's help can't show ${schema.$ref}. Write its fields in place.`,
    );
  }

  if (schema.const !== undefined) {
    return toLiteral(schema.const);
  }

  if (schema.enum) {
    return schema.enum.map((choice) => toLiteral(choice)).join(" | ");
  }

  const choices = schema.anyOf ?? schema.oneOf;

  if (choices) {
    return choices
      .filter((choice) => isSchema(choice))
      .map((choice) => toShape(choice, indent))
      .join(" | ");
  }

  if (schema.type === "array") {
    const { items } = schema;
    return isSchema(items) ? `[${toShape(items, indent)}, …]` : "[…]";
  }

  if (schema.type === "object") {
    return toObject(schema, indent);
  }

  if (schema.type === "integer" || schema.type === "number") {
    return `number${toRange(schema)}`;
  }

  return schema.format === "date"
    ? '"YYYY-MM-DD"'
    : (schema.format ?? (typeof schema.type === "string" ? schema.type : "anything"));
}
