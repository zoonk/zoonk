import {
  PHONE_OPERATIONS,
  type PhoneOperation,
  needsKey,
} from "@zoonk/core/schools/phone/run-phone-operation";
import { SCHOOL_SESSION_HEADER } from "@zoonk/core/schools/sessions/school-session-token";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type ZodOpenApiOperationObject,
  type ZodOpenApiPathItemObject,
  type ZodOpenApiPathsObject,
  createDocument,
} from "zod-openapi";
import { sessionPaths } from "../../src/lib/openapi/paths/sessions";
import { errorSchema } from "../../src/lib/openapi/schemas/common";
import {
  errorResponse,
  internalErrorResponse,
  jsonResponse,
} from "../../src/lib/openapi/schemas/responses";
import { schoolErrorCodes } from "../../src/lib/schools/school-responses";
import { schoolFilePaths } from "./file-paths";
import { SCHOOL_SHAPES } from "./shapes";
import { ANSWERED, tidyTypes } from "./tidy-types";

type Requirement = Record<string, string[]>;

/** An adult's Zoonk account, or the session a child or a family got in with. Never both in one request. */
const ACCOUNT: Requirement = { bearerAuth: [] };
const SCHOOL_SESSION: Requirement = { schoolSession: [] };

/** How an adult signs in, which is every Zoonk app's. */
const ADULT_SIGN_IN = {
  "/email-sign-in-codes": sessionPaths["/email-sign-in-codes"],
  "/sessions/apple": sessionPaths["/sessions/apple"],
  "/sessions/current": sessionPaths["/sessions/current"],
  "/sessions/email-code": sessionPaths["/sessions/email-code"],
  "/sessions/google": sessionPaths["/sessions/google"],
} satisfies ZodOpenApiPathsObject;

const refusalSchema = errorSchema
  .extend({
    error: errorSchema.shape.error.extend({
      details: z.object({
        name: z
          .string()
          .optional()
          .meta({ description: "Whose name the words need, such as who is signed in here" }),
        reason: z
          .string()
          .meta({ description: "Why, in one word. A build must accept one it doesn't know" }),
      }),
    }),
  })
  .meta({ id: "Refusal" });

/** `shaped` leaves this name on what core passes on as it is. */
const shapeOf = z.object({ shape: z.string().optional() });

const REFUSED = "It can't be done as things are now";

/** Written once and pointed at by every operation, so a generated client has one type for each. */
const ERRORS = {
  "400": {
    ...errorResponse("Something in the request doesn't fit. `details` names each field"),
    id: "InvalidRequest",
  },
  "401": {
    ...errorResponse(
      "Nobody is signed in, the session ended, or the request carries an account and a school session",
    ),
    id: "SignedOut",
  },
  "402": {
    ...jsonResponse(
      refusalSchema,
      `The school's plan is over, so nothing changes there. Error code: ${schoolErrorCodes.planEnded}`,
    ),
    id: "PlanEnded",
  },
  "404": { ...errorResponse("It isn't there, or it isn't theirs"), id: "NotThere" },
  "409": {
    ...jsonResponse(refusalSchema, `${REFUSED}. Error code: ${schoolErrorCodes.refused}`),
    id: "Refused",
  },
  "428": {
    ...errorResponse(
      `The person proves it's them first, with \`sendSecondStepCode\` and \`proveSecondStep\`, and it's sent again. Error code: ${schoolErrorCodes.secondStepNeeded}`,
    ),
    id: "SecondStepNeeded",
  },
  "429": {
    ...errorResponse(`Too many tries for a day. Error code: ${schoolErrorCodes.tooManyTries}`),
    id: "TooManyTries",
  },
  "500": { ...internalErrorResponse, id: "ServerError" },
};

const heldResponse = {
  ...jsonResponse(
    z.object({ held: z.literal(true) }).meta({ id: "Held" }),
    "Its person left the school before it arrived, so the office decides",
  ),
  id: "HeldForOffice",
};

function toTypeName(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function toWords(name: string): string {
  return toTypeName(name).replaceAll(/[A-Z]/gu, (letter, at) =>
    at === 0 ? letter : ` ${letter.toLowerCase()}`,
  );
}

type Types = ReadonlyMap<string, { input: z.ZodType; output: z.ZodType }>;

/** The type itself, for an answer that can be nothing. */
function unwrap(schema: z.ZodType): z.ZodType {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Zod types what's inside as its core.
  return schema instanceof z.ZodNullable ? (schema.unwrap() as z.ZodType) : schema;
}

/**
 * Each operation's input and output under its own name, so a generated client reads `SeeRollInput` and
 * `SeeRollOutput`. Another operation that holds one of them then points at it. One that two operations
 * start from is a type of each, and one that core named keeps its name.
 */
function nameTypes(): Types {
  const uses = Map.groupBy(
    PHONE_OPERATIONS.flatMap(({ input, output }) => [input, output].map((one) => unwrap(one))),
    (schema) => schema,
  );

  const withName = (schema: z.ZodType, id: string): z.ZodType => {
    const type = unwrap(schema);

    if (z.globalRegistry.get(type)?.id) {
      return schema;
    }

    if ((uses.get(type)?.length ?? 0) > 1) {
      const own = type.meta({ ...type.meta(), id });
      return type === schema ? own : own.nullable();
    }

    z.globalRegistry.add(type, { ...z.globalRegistry.get(type), id });
    return schema;
  };

  return new Map(
    PHONE_OPERATIONS.map(({ input, name, output }) => [
      name,
      {
        input: withName(input, `${toTypeName(name)}Input`),
        output: withName(output, `${toTypeName(name)}Output`),
      },
    ]),
  );
}

function getSecurity(operation: PhoneOperation): Requirement[] {
  if (operation.kind === "task") {
    return [...(operation.beforeSignIn ? [{}] : []), ACCOUNT, SCHOOL_SESSION];
  }

  const { audiences } = operation;

  return [
    ...(audiences.includes("staff") || audiences.includes("family") ? [ACCOUNT] : []),
    ...(audiences.includes("student") || audiences.includes("family") ? [SCHOOL_SESSION] : []),
  ];
}

function toBody(operation: PhoneOperation, input: z.ZodType) {
  const files = operation.kind === "task" ? operation.files : null;
  const file = z.string().meta({ format: "binary", type: "string" });

  return files
    ? {
        content: {
          "multipart/form-data": {
            schema: z.object({
              file:
                files === "one"
                  ? file
                  : z
                      .array(file)
                      .meta({
                        description:
                          "Any number, or none. For a test's sheet, each file's name is the id of the question whose box it was cut from",
                      }),
              input,
            }),
          },
        },
        required: true,
      }
    : { content: { "application/json": { schema: input } }, required: true };
}

/** What's there now goes along when somebody else changed the same thing first. */
function toConflict(operation: PhoneOperation, types: Types) {
  const see =
    operation.kind !== "task" && operation.action === "change" ? operation.whenChanged : null;

  const now = see && types.get(see.name)?.output;

  return now
    ? jsonResponse(
        z
          .object({
            error: refusalSchema.shape.error.extend({
              details: refusalSchema.shape.error.shape.details.extend({
                now: now
                  .optional()
                  .meta({ description: "What's there now, when somebody else changed it first" }),
              }),
            }),
          })
          .meta({ id: `${toTypeName(operation.name)}Refusal` }),
        `${REFUSED}. Error code: ${schoolErrorCodes.refused}`,
      )
    : ERRORS["409"];
}

const keySchema = uuidSchema().meta({
  description:
    "Made by the device for this one change. Sent again with the same key, it's saved once and answers the same",
});

function toOperation(operation: PhoneOperation, types: Types): ZodOpenApiOperationObject {
  const { name } = operation;
  const { input, output } = types.get(name) ?? operation;
  const isKeyed = needsKey(operation);
  const takesKey = isKeyed || (operation.kind !== "task" && operation.action === "change");

  return {
    operationId: name,
    requestBody: toBody(operation, input),
    ...(takesKey && {
      requestParams: {
        header: z.object({ "Idempotency-Key": isKeyed ? keySchema : keySchema.optional() }),
      },
    }),
    responses: {
      "200": jsonResponse(z.object({ data: output }), "Done"),
      ...(isKeyed && { "202": heldResponse }),
      ...ERRORS,
      "409": toConflict(operation, types),
    },
    security: getSecurity(operation),
    summary: toWords(name),
    tags: [operation.kind === "task" ? "tasks" : operation.area],
  };
}

const METHODS = ["delete", "get", "post"] as const;

/** What isn't an operation of ours by name, which a school session opens as well as an account. */
function withErrors(paths: ZodOpenApiPathsObject): ZodOpenApiPathsObject {
  return Object.fromEntries(
    Object.entries(paths).map(([path, item]) => {
      const kept: ZodOpenApiPathItemObject = {};

      for (const method of METHODS) {
        const operation = item[method];

        if (operation) {
          kept[method] = {
            security: [ACCOUNT, SCHOOL_SESSION],
            ...operation,
            responses: { ...operation.responses, "500": ERRORS["500"] },
          };
        }
      }

      return [path, kept];
    }),
  );
}

/**
 * What the schools' iPhone and Android apps are made from. Apart from the learners' contract, so their apps
 * never load it, and made from core's own list, so nothing here is written by hand.
 */
export function createSchoolsOpenAPIDocument() {
  const types = nameTypes();

  const operations: ZodOpenApiPathsObject = Object.fromEntries(
    PHONE_OPERATIONS.toSorted((a, b) => a.name.localeCompare(b.name)).map((operation) => [
      `/schools/${operation.name}`,
      { post: toOperation(operation, types) },
    ]),
  );

  const document = createDocument(
    {
      components: {
        schemas: Object.fromEntries(
          Object.entries(SCHOOL_SHAPES).map(([id, schema]) => [
            id,
            schema.meta({ ...schema.meta(), id }),
          ]),
        ),
        securitySchemes: {
          bearerAuth: {
            description: "An adult's Zoonk session, in the Authorization header",
            scheme: "bearer",
            type: "http",
          },
          schoolSession: {
            description: "What a child or a family got when they signed in",
            in: "header",
            name: SCHOOL_SESSION_HEADER,
            type: "apiKey",
          },
        },
      },
      info: {
        description:
          "Everything a teacher, a student or a family does in Zoonk for Schools, by the name of what it does. A school's words come in every language it has, and a picture's address opens as it is.",
        title: "Zoonk for Schools API",
        version: "1.0.0",
      },
      openapi: "3.0.3",
      paths: { ...withErrors(ADULT_SIGN_IN), ...withErrors(schoolFilePaths), ...operations },
      servers: [{ description: "API v1", url: "/v1" }],
    },
    {
      outputIdSuffix: ANSWERED,
      override: ({ jsonSchema, zodSchema }) => {
        const { shape } = shapeOf.parse(z.globalRegistry.get(zodSchema) ?? {});

        if (shape) {
          Object.keys(jsonSchema).forEach((key) => Reflect.deleteProperty(jsonSchema, key));
          Object.assign(jsonSchema, { $ref: `#/components/schemas/${shape}` });
        }

        // OpenAPI 3.0 has one `example`.
        const example = jsonSchema.examples?.[0];

        if (example !== undefined) {
          Object.assign(jsonSchema, { example });
          delete jsonSchema.examples;
        }
      },
    },
  );

  return tidyTypes(document);
}
