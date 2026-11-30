import { PROGRAM_LANGUAGE_IDS } from "@zoonk/core/library/activities/programs/program-languages";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createOpenAPIDocument } from "./create-document";

function* schemaNodes(value: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(value)) {
    for (const item of value) {
      yield* schemaNodes(item);
    }
  } else if (value && typeof value === "object") {
    const node: Record<string, unknown> = { ...value };
    yield node;

    for (const item of Object.values(node)) {
      yield* schemaNodes(item);
    }
  }
}

const activity = z.object({
  properties: z.object({
    fields: z.object({ properties: z.object({ language: z.unknown() }) }),
    template: z.object({ const: z.string().optional(), enum: z.array(z.string()).optional() }),
  }),
});

const operation = z.object({
  post: z.object({
    requestBody: z.object({
      content: z.object({
        "application/json": z.object({
          schema: z.object({ properties: z.object({ language: z.unknown() }) }),
        }),
      }),
    }),
  }),
});

function getStepLanguages(entries: Record<string, unknown>[]) {
  const languages = { codeRunner: [] as unknown[], codeTracer: [] as unknown[] };

  for (const node of entries) {
    const parsed = activity.safeParse(node);

    if (parsed.success) {
      const { fields, template } = parsed.data.properties;
      const id = template.const ?? template.enum?.[0];

      if (id === "codeRunner" || id === "codeTracer") {
        languages[id].push(fields.properties.language);
      }
    }
  }

  return languages;
}

function hasLanguageEnum(node: Record<string, unknown>, ids: ReadonlySet<string>) {
  return (
    Array.isArray(node.enum) &&
    node.enum.some((value: unknown) => typeof value === "string" && ids.has(value))
  );
}

describe("published programming language identifiers", () => {
  it.each(["3.0.3", "3.1.0"] as const)("remain open strings in OpenAPI %s", (openapi) => {
    const document = createOpenAPIDocument({ openapi });
    const entries = [...schemaNodes(document)];
    const languageIds = new Set<string>(PROGRAM_LANGUAGE_IDS);
    const { codeRunner, codeTracer } = getStepLanguages(entries);
    const run = operation.parse(document.paths?.["/code-runs"]);

    expect(entries.filter((node) => hasLanguageEnum(node, languageIds))).toStrictEqual([]);
    expect(codeRunner).not.toHaveLength(0);
    expect(codeTracer).not.toHaveLength(0);

    expect([...codeRunner, ...codeTracer]).toStrictEqual(
      Array.from({ length: codeRunner.length + codeTracer.length }, () => ({ type: "string" })),
    );

    expect(
      run.post.requestBody.content["application/json"].schema.properties.language,
    ).toStrictEqual({ type: "string" });
  });
});
