import { type BrandCapability } from "@zoonk/core/brands/capabilities/define-capability";
import { toolCompaniesSchema } from "@zoonk/core/brands/capabilities/list-companies";
import { BRAND_CAPABILITIES, UPLOAD_CAPABILITIES } from "@zoonk/core/brands/capabilities/registry";
import { z } from "zod";
import { type ZodOpenApiOperationObject, createDocument } from "zod-openapi";

const API_ADDRESS = "https://api.zoonk.com";

const errorSchema = z
  .object({
    error: z.object({
      code: z.string(),
      message: z.string(),
      url: z.url().optional().meta({ description: "Where a person can do something about it" }),
    }),
  })
  .meta({ id: "Error" });

function refusal(description: string) {
  return { content: { "application/json": { schema: errorSchema } }, description };
}

const REFUSALS = {
  "400": refusal("Something in the request is wrong; the message says what"),
  "401": refusal("No token, or one that ended"),
  "403": refusal("The person's role, or the token's scopes, don't cover it"),
  "404": refusal("No such company or record among the ones this token reaches"),
};

const company = z
  .string()
  .meta({ description: "The company's name in its zoonk.app address, or its id" });

function namesInPath(path: string): string[] {
  return [...path.matchAll(/\{(?<name>\w+)\}/gu)].flatMap((match) => match.groups?.name ?? []);
}

function pickInputs(input: z.ZodObject, keep: (name: string) => boolean): z.ZodObject {
  return z.object(Object.fromEntries(Object.entries(input.shape).filter(([name]) => keep(name))));
}

function toOperation(capability: BrandCapability): ZodOpenApiOperationObject {
  const { description, effect, input, method, name, open, output, path, title } = capability;
  const inPath = namesInPath(path);
  const named = pickInputs(input, (key) => inPath.includes(key));
  const rest = pickInputs(input, (key) => !inPath.includes(key));

  return {
    description,
    operationId: name,
    requestParams: { path: named.extend({ company }), ...(method === "GET" && { query: rest }) },
    ...(method === "POST" && {
      requestBody: { content: { "application/json": { schema: rest } } },
    }),
    responses: {
      "200": { content: { "application/json": { schema: output } }, description: title },
      ...REFUSALS,
      ...(!open && { "402": refusal("The company has no active plan") }),
      ...(effect === "propose" && { "429": refusal("50 suggestions already wait to be read") }),
    },
    security: [{ oauth: [effect === "read" ? "brand:read" : "brand:propose"] }],
    summary: title,
  };
}

/** The companies' own API. It isn't in the learners' document, which the native apps generate code from. */
export function createBrandOpenAPIDocument() {
  const paths = Object.groupBy([...BRAND_CAPABILITIES, ...UPLOAD_CAPABILITIES], ({ path }) => path);

  return createDocument({
    components: {
      securitySchemes: {
        oauth: {
          flows: {
            authorizationCode: {
              authorizationUrl: `${API_ADDRESS}/v1/auth/oauth2/authorize`,
              refreshUrl: `${API_ADDRESS}/v1/auth/oauth2/token`,
              scopes: {
                "brand:propose": "Suggest changes for a person to approve",
                "brand:read": "Read the company's page, content, customers and numbers",
              },
              tokenUrl: `${API_ADDRESS}/v1/auth/oauth2/token`,
            },
          },
          type: "oauth2",
        },
      },
    },
    info: {
      description:
        "What a company's own tools can read and suggest. Nothing here changes what people see: an admin approves each suggestion with a passkey.",
      title: "Zoonk for Brands API",
      version: "1.0.0",
    },
    openapi: "3.1.0",
    paths: {
      "/companies": {
        get: {
          description: "The companies this token works for, and the person's role in each.",
          operationId: "list_companies",
          responses: {
            "200": {
              content: { "application/json": { schema: toolCompaniesSchema } },
              description: "Companies",
            },
            "401": REFUSALS["401"],
          },
          security: [{ oauth: ["brand:read"] }],
          summary: "Companies",
        },
      },
      ...Object.fromEntries(
        Object.entries(paths).map(([path, capabilities = []]) => [
          `/companies/{company}${path}`,
          Object.fromEntries(
            capabilities.map((capability) => [
              capability.method === "GET" ? "get" : "post",
              toOperation(capability),
            ]),
          ),
        ]),
      ),
    },
    servers: [{ url: `${API_ADDRESS}/v1` }],
  });
}
