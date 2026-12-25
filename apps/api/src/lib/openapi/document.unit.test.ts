import { describe, expect, it } from "vitest";
import { z } from "zod";
import { projectContract } from "../../../contract/project.mts";
import { createOpenAPIDocument } from "./create-document";
import { openAPIDocument } from "./document";
import { serializedStepSchema } from "./schemas/language-exercise";

const UUID = "00000000-0000-4000-8000-000000000001";
const DOCUMENTED_METHODS = ["delete", "get", "patch", "post", "put"] as const;

const responseContractSchema = z.object({ description: z.string() }).loose();

const operationContractSchema = z
  .object({
    deprecated: z.boolean().optional(),
    operationId: z.string().min(1),
    responses: z.record(z.string(), responseContractSchema),
    security: z.array(z.record(z.string(), z.array(z.string()))),
  })
  .loose();

const pathItemContractSchema = z
  .object({
    delete: operationContractSchema.optional(),
    get: operationContractSchema.optional(),
    patch: operationContractSchema.optional(),
    post: operationContractSchema.optional(),
    put: operationContractSchema.optional(),
  })
  .loose();

const documentContractSchema = z
  .object({
    components: z
      .object({
        schemas: z.record(z.string(), z.unknown()),
        securitySchemes: z
          .object({
            bearerAuth: z.object({ scheme: z.literal("bearer"), type: z.literal("http") }),
            cookieAuth: z.object({
              in: z.literal("cookie"),
              name: z.string().min(1),
              type: z.literal("apiKey"),
            }),
          })
          .loose(),
      })
      .loose(),
    paths: z.record(z.string(), pathItemContractSchema),
  })
  .loose();

/** A schema property named `examples` (an activity's formula examples) is data, not the keyword. */
function hasKeyword(value: unknown, keyword: string, parentKey?: string): boolean {
  if (Array.isArray(value)) {
    return value.some((item) => hasKeyword(item, keyword));
  }

  if (typeof value !== "object" || value === null) {
    return false;
  }

  return Object.entries(value).some(
    ([key, child]) =>
      (key === keyword && parentKey !== "properties") || hasKeyword(child, keyword, key),
  );
}

function intersectsSchemas(value: unknown): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return Object.entries(value).some(
    ([key, child]) =>
      (key === "allOf" && Array.isArray(child) && child.length > 1) || intersectsSchemas(child),
  );
}

describe("OpenAPI document", () => {
  it("keeps the public Plan response closed to keys outside its contract", () => {
    const document = documentContractSchema.parse(openAPIDocument);

    expect(document.components.schemas.Plan).toHaveProperty("additionalProperties", false);

    expect(document.components.schemas.Plan).toHaveProperty(
      "properties.access.additionalProperties",
      false,
    );
  });

  it("creates an OpenAPI 3.0 compatibility document for Swift generation", () => {
    const swiftDocument = createOpenAPIDocument({
      cookieName: "__Secure-better-auth.session_token",
      openapi: "3.0.3",
    });

    expect(swiftDocument.openapi).toBe("3.0.3");
    expect(hasKeyword(swiftDocument, "examples")).toBe(false);

    expect(swiftDocument.components?.securitySchemes?.cookieAuth).toMatchObject({
      name: "__Secure-better-auth.session_token",
    });
  });

  it.each(["android", "apple"] as const)(
    "gives %s's client nothing deprecated, which its own generated code would reference and fail to build",
    (platform) => {
      const document = createOpenAPIDocument({ cookieName: "token", openapi: "3.0.3" });
      const client: unknown = JSON.parse(projectContract(JSON.stringify(document), platform));

      expect(hasKeyword(client, "deprecated")).toBe(false);
    },
  );

  it("never intersects closed objects in practice questions, which strict clients can't decode", () => {
    const schemas = createOpenAPIDocument({ cookieName: "token", openapi: "3.0.3" }).components
      ?.schemas as Record<string, { properties?: Record<string, unknown> }>;

    const practice = schemas.MistakePractice?.properties?.practice as {
      items: { properties: { questions: { items: object } } };
    };

    expect(practice.items.properties.questions.items).not.toHaveProperty("allOf");
  });

  it("never intersects closed objects in a lesson's screens, which strict clients can't decode", () => {
    const schemas = createOpenAPIDocument({ cookieName: "token", openapi: "3.0.3" }).components
      ?.schemas;

    expect(intersectsSchemas(schemas?.PlayableLibraryStep)).toBe(false);
  });

  it("owns its authentication schemes without publishing Better Auth internals", () => {
    const document = documentContractSchema.parse(openAPIDocument);

    expect(document.components.securitySchemes).toMatchObject({
      bearerAuth: { scheme: "bearer", type: "http" },
      cookieAuth: { in: "cookie", name: "better-auth.session_token", type: "apiKey" },
    });

    expect(document.paths).not.toHaveProperty("/sign-in/email");
    expect(document.paths).not.toHaveProperty("/sign-up/email");
    expect(document.paths).not.toHaveProperty("/sign-out");
    expect(document.paths).not.toHaveProperty("/auth/sign-in/apple-native");

    expect(
      Object.keys(document.paths)
        .filter((path) => path !== "/auth/health")
        .every((path) => !path.startsWith("/auth/")),
    ).toBe(true);
  });

  it("gives every public operation a unique ID and an explicit security contract", () => {
    const document = documentContractSchema.parse(openAPIDocument);

    const operations = Object.values(document.paths).flatMap((pathItem) =>
      DOCUMENTED_METHODS.flatMap((method) => {
        const operation = pathItem[method];
        return operation ? [operation] : [];
      }),
    );

    const operationIds = operations.map((operation) => operation.operationId);

    expect(new Set(operationIds).size).toBe(operationIds.length);
    expect(operations.every((operation) => Array.isArray(operation.security))).toBe(true);
  });

  it("documents the shared internal error response for every product operation", () => {
    const document = documentContractSchema.parse(openAPIDocument);

    const operations = Object.entries(document.paths).flatMap(([path, pathItem]) =>
      DOCUMENTED_METHODS.flatMap((method) => {
        const operation = pathItem[method];

        return operation ? [{ method, operation, path }] : [];
      }),
    );

    const productOperationsWithoutInternalErrors = operations
      .filter(({ path }) => path !== "/auth/health")
      .filter(({ operation }) => !Object.hasOwn(operation.responses, "500"))
      .map(({ method, path }) => `${method.toUpperCase()} ${path}`);

    expect(productOperationsWithoutInternalErrors).toStrictEqual([]);
    expect(document.paths["/auth/health"]?.get?.responses).not.toHaveProperty("500");
  });

  it("documents public and user-authenticated endpoint security", () => {
    const document = documentContractSchema.parse(openAPIDocument);
    const authenticated = [{ bearerAuth: [] }, { cookieAuth: [] }];
    const optionalAuthentication = [{}, ...authenticated];

    expect(document.paths["/auth/health"]?.get?.security).toStrictEqual([]);
    expect(document.paths["/courses"]?.get?.security).toStrictEqual([]);
    expect(document.paths["/feedback"]?.post?.security).toStrictEqual(optionalAuthentication);
    expect(document.paths["/me"]?.get?.security).toStrictEqual(authenticated);
    expect(document.paths["/me"]?.patch?.security).toStrictEqual(authenticated);
    expect(document.paths["/me/subscriptions/apple"]?.post?.security).toStrictEqual(authenticated);
    expect(document.paths["/subscriptions/apple/notifications"]?.post?.security).toStrictEqual([]);
    expect(document.paths["/me/subscriptions/google"]?.post?.security).toStrictEqual(authenticated);
    expect(document.paths["/subscriptions/google/notifications"]?.post?.security).toStrictEqual([]);
  });

  it("documents native session endpoint security", () => {
    const document = documentContractSchema.parse(openAPIDocument);

    expect(document.paths["/email-sign-in-codes"]?.post?.security).toStrictEqual([]);

    expect(document.paths["/email-sign-in-codes"]?.post?.responses).toHaveProperty("403");
    expect(document.paths["/sessions/apple"]?.post?.security).toStrictEqual([]);
    expect(document.paths["/sessions/apple"]?.post?.responses).toHaveProperty("403");
    expect(document.paths["/sessions/email-code"]?.post?.security).toStrictEqual([]);
    expect(document.paths["/sessions/email-code"]?.post?.responses).toHaveProperty("403");
    expect(document.paths["/sessions/google"]?.post?.security).toStrictEqual([]);
    expect(document.paths["/sessions/google"]?.post?.responses).toHaveProperty("403");
  });

  it("documents idempotent sign-out with authenticated client generation", () => {
    const document = documentContractSchema.parse(openAPIDocument);
    const authenticated = [{ bearerAuth: [] }, { cookieAuth: [] }];

    expect(document.paths["/sessions/current"]?.delete?.security).toStrictEqual(authenticated);
    expect(document.paths["/sessions/current"]?.delete?.responses).not.toHaveProperty("401");
  });
});

describe("OpenAPI response schemas", () => {
  it("types the content of each serialized language exercise", () => {
    const step = {
      content: {
        options: [{ feedback: "Right", id: "cloud", isCorrect: true, text: "A cloud" }],
        question: "How do we picture an electron today?",
      },
      fillBlankOptions: [],
      id: UUID,
      kind: "multipleChoice",
      matchColumnsRightItems: [],
      position: 0,
      readingPromptWords: [],
      sentence: null,
      sentenceWordOptions: [],
      translationOptions: [],
      vocabularyOptions: [],
      word: null,
      wordBankOptions: [],
    };

    expect(serializedStepSchema.safeParse(step).success).toBe(true);

    expect(
      serializedStepSchema.safeParse({ ...step, content: { text: "Untyped content" } }).success,
    ).toBe(false);
  });
});
