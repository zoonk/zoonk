import { readFileSync } from "node:fs";
import { PHONE_OPERATIONS } from "@zoonk/core/schools/phone/run-phone-operation";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CONTRACT_PATH, projectContract } from "../../contract/project.mts";
import { createSchoolsOpenAPIDocument } from "./create-schools-document";

type Part = { path: string; schema: unknown };

/** The learners' own types, which are theirs to name. */
const ofLearners = new Set(
  Object.keys(
    z
      .object({ components: z.object({ schemas: z.record(z.string(), z.unknown()) }) })
      .parse(JSON.parse(readFileSync(CONTRACT_PATH, "utf8"))).components.schemas,
  ),
);

function unwrap(schema: z.ZodType): z.ZodType {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Zod types what's inside as its core.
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

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- They came from `zodSchema` above.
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

  it.each(["android", "apple"] as const)("can be made into the %s app's client", (platform) => {
    expect(() => projectContract(JSON.stringify(document), platform)).not.toThrow();
  });
});
