import { readFileSync } from "node:fs";
import { PHONE_OPERATIONS } from "@zoonk/core/schools/phone/run-phone-operation";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CONTRACT_PATH, projectContract } from "../../contract/project.mts";
import { createSchoolsOpenAPIDocument } from "./create-schools-document";

type Part = { path: string; schema: unknown };

const learners = z
  .object({ components: z.object({ schemas: z.record(z.string(), z.unknown()) }) })
  .parse(JSON.parse(readFileSync(CONTRACT_PATH, "utf8"))).components.schemas;

/** The learners' own types, which are theirs to name. */
const ofLearners = new Set(Object.keys(learners));

const kindsSchema = z.object({
  discriminator: z.object({ mapping: z.record(z.string(), z.string()) }).optional(),
  properties: z.record(z.string(), z.unknown()).optional(),
});

/** What a type holds: its fields, or the kinds it can be with the type of each. */
function listParts(schema: unknown) {
  const { discriminator, properties } = kindsSchema.parse(schema);
  return { fields: Object.keys(properties ?? {}).toSorted(), kinds: discriminator?.mapping ?? {} };
}

function unwrap(schema: z.ZodType): z.ZodType {
  return schema instanceof z.ZodNullable ? (schema.unwrap() as z.ZodType) : schema;
}

function getId(schema: z.core.$ZodType): string | undefined {
  return z.globalRegistry.get(schema)?.id;
}

/** Every object, choice and union written inside another, with no name of its own nor above it. */
function listUnnamed(schema: z.ZodType, io: "input" | "output"): z.core.$ZodType[] {
  const named: string[] = [];
  const found: Part[] = [];
  const KINDS = [z.ZodEnum, z.ZodObject, z.ZodUnion];

  z.toJSONSchema(schema, {
    io,
    override: ({ path, zodSchema }) => {
      const at = `/${path.join("/")}/`;

      if (path.length > 0 && getId(zodSchema)) {
        named.push(at);
      } else if (path.length > 0 && KINDS.some((Kind) => zodSchema instanceof Kind)) {
        found.push({ path: at, schema: zodSchema });
      }
    },
    unrepresentable: "any",
  });

  return found
    .filter(({ path }) => !named.some((name) => path.startsWith(name)))
    .map((part) => part.schema as z.core.$ZodType);
}

describe("the schools' contract", () => {
  const document = createSchoolsOpenAPIDocument();
  const schemas = Object.keys(document.components?.schemas ?? {});

  it("has one operation for each thing a phone can ask for", () => {
    const ids = Object.values(document.paths ?? {}).flatMap(({ delete: drop, get, post }) =>
      [drop, get, post].flatMap((operation) => operation?.operationId ?? []),
    );

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toStrictEqual(expect.arrayContaining(PHONE_OPERATIONS.map(({ name }) => name)));
  });

  it("names a type that two operations share", () => {
    const names = new Map(
      PHONE_OPERATIONS.flatMap(({ input, name, output }) => [
        [unwrap(input), `${name}, input`] as const,
        [unwrap(output), `${name}, output`] as const,
      ]),
    );

    const parts = [...names].flatMap(([schema, name]) =>
      listUnnamed(schema, name.endsWith("input") ? "input" : "output").map((part) => ({
        name,
        part,
      })),
    );

    const shared = [...Map.groupBy(parts, ({ part }) => part).values()]
      .map((group) => [...new Set(group.map(({ name }) => name))])
      .filter((group) => group.length > 1);

    expect(shared, "Give it `.meta({ id })` where it's defined").toStrictEqual([]);
  });

  it("has each of its own types once", () => {
    const twice = schemas.filter(
      (name) =>
        !ofLearners.has(name) && name.endsWith("Output") && schemas.includes(name.slice(0, -6)),
    );

    expect(twice).toStrictEqual([]);
  });

  it("means what the learners' contract means by a name both have", () => {
    const shared = Object.entries(document.components?.schemas ?? {}).filter(([name]) =>
      ofLearners.has(name),
    );

    // The phones play a lesson with one code, so a checked answer reads the same from either.
    expect(shared.length).toBeGreaterThan(0);

    expect(shared.map(([name, schema]) => [name, listParts(schema)])).toStrictEqual(
      shared.map(([name]) => [name, listParts(learners[name])]),
    );
  });

  it.each(["android", "apple"] as const)("can be made into the %s app's client", (platform) => {
    expect(() => projectContract(JSON.stringify(document), platform)).not.toThrow();
  });
});
