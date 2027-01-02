import { type BrandCapability } from "@zoonk/core/brands/capabilities/define-capability";
import { toolCompaniesSchema } from "@zoonk/core/brands/capabilities/list-companies";
import { UPLOAD_CAPABILITIES, listCapabilities } from "@zoonk/core/brands/capabilities/registry";
import { type CompanyProduct } from "@zoonk/core/companies/get-company-editor";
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

/** What each product's document says of itself. */
const DOCUMENTS = {
  brands: {
    // Its companies have one kind of address, so the document doesn't name the other product's.
    companies: z.object({
      companies: z.array(toolCompaniesSchema.shape.companies.element.omit({ product: true })),
    }),
    company: "The company's name in its zoonk.app address, or its id",
    description:
      "What a company's own tools can read and suggest. Nothing here changes what people see: an admin approves each suggestion with a passkey.",
    reads: "Read the company's page, content, customers and numbers",
    title: "Zoonk for Brands API",
  },
  teams: {
    companies: toolCompaniesSchema,
    company: "The company's id, which list_companies answers",
    description:
      "What a company's own tools can read and suggest about the training of its people. Nothing here gives anybody anything: a person approves each request with a passkey.",
    reads: "Read the company's courses, teams and results",
    title: "Zoonk for Teams API",
  },
} as const satisfies Record<CompanyProduct, object>;

function namesInPath(path: string): string[] {
  return [...path.matchAll(/\{(?<name>\w+)\}/gu)].flatMap((match) => match.groups?.name ?? []);
}

function pickInputs(input: z.ZodObject, keep: (name: string) => boolean): z.ZodObject {
  return z.object(Object.fromEntries(Object.entries(input.shape).filter(([name]) => keep(name))));
}

function toOperation(
  capability: BrandCapability,
  product: CompanyProduct,
): ZodOpenApiOperationObject {
  const company = z.string().meta({ description: DOCUMENTS[product].company });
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

/** The companies' own API, one document for each product. It isn't in the learners', which the native apps generate code from. */
export function createCompanyOpenAPIDocument(product: CompanyProduct) {
  const { companies, description, reads, title } = DOCUMENTS[product];

  const capabilities = [
    ...listCapabilities(product),
    ...(product === "brands" ? UPLOAD_CAPABILITIES : []),
  ];

  const paths = Object.groupBy(capabilities, ({ path }) => path);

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
                "brand:read": reads,
              },
              tokenUrl: `${API_ADDRESS}/v1/auth/oauth2/token`,
            },
          },
          type: "oauth2",
        },
      },
    },
    info: { description, title, version: "1.0.0" },
    openapi: "3.1.0",
    paths: {
      "/companies": {
        get: {
          description: "The companies this token works for, and the person's role in each.",
          operationId: "list_companies",
          ...(product === "teams" && {
            requestParams: {
              query: z.object({
                product: z
                  .literal("teams")
                  .meta({
                    description: "Without it, the answer has only companies with a public page",
                  }),
              }),
            },
          }),
          responses: {
            "200": {
              content: { "application/json": { schema: companies } },
              description: "Companies",
            },
            "401": REFUSALS["401"],
          },
          security: [{ oauth: ["brand:read"] }],
          summary: "Companies",
        },
      },
      ...Object.fromEntries(
        Object.entries(paths).map(([path, atPath = []]) => [
          `/companies/{company}${path}`,
          Object.fromEntries(
            atPath.map((capability) => [
              capability.method === "GET" ? "get" : "post",
              toOperation(capability, product),
            ]),
          ),
        ]),
      ),
    },
    servers: [{ url: `${API_ADDRESS}/v1` }],
  });
}
