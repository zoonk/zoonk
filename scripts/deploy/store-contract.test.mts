import { describe, expect, it } from "vitest";
import { breakingChanges, calls, newValues } from "./store-contract.mts";

const stage = { enum: ["dayBefore", "examDay"], type: "string" };

const choice = {
  additionalProperties: false,
  properties: { kind: { enum: ["choice"], type: "string" }, option: { type: "string" } },
  required: ["kind", "option"],
  type: "object",
};

const typed = {
  additionalProperties: false,
  properties: { kind: { enum: ["typed"], type: "string" }, text: { type: "string" } },
  required: ["kind", "text"],
  type: "object",
};

const unknown = {
  properties: { kind: { enum: ["choice", "typed", "__unknown_api_union_tag__"], type: "string" } },
  required: ["kind"],
  type: "object",
};

const exam = {
  additionalProperties: false,
  properties: { day: { type: "string" }, stage },
  required: ["day", "stage"],
  type: "object",
};

const released = {
  Choice: choice,
  Exam: exam,
  Start: { additionalProperties: false, properties: { note: { type: "string" } }, type: "object" },
  Today: {
    additionalProperties: false,
    properties: {
      answer: {
        oneOf: ["Choice", "Typed", "Unknown"].map((name) => ({
          $ref: `#/components/schemas/${name}`,
        })),
      },
      exam: { allOf: [{ $ref: "#/components/schemas/Exam" }], nullable: true },
    },
    required: ["answer", "exam"],
    type: "object",
  },
  Typed: typed,
  Unknown: unknown,
};

function content(name: string) {
  return { "application/json": { schema: { $ref: `#/components/schemas/${name}` } } };
}

function contract(schemas: Record<string, unknown>, paths: Record<string, unknown> = {}) {
  return JSON.stringify({
    components: { schemas },
    info: { title: "Zoonk", version: "1" },
    openapi: "3.0.3",
    paths: {
      "/today": {
        get: {
          operationId: "getToday",
          responses: { "200": { content: content("Today"), description: "Today" } },
        },
        post: {
          operationId: "startToday",
          requestBody: { content: content("Start") },
          responses: { "204": { description: "Started" } },
        },
      },
      ...paths,
    },
  });
}

function changes(schemas: Record<string, unknown>, paths?: Record<string, unknown>) {
  return breakingChanges({
    current: contract({ ...released, ...schemas }, paths),
    released: contract(released),
  });
}

/** The released union with its `Choice` replaced by a schema of another name. */
function renamedChoice(schema: unknown) {
  return {
    Picked: schema,
    Today: {
      ...released.Today,
      properties: {
        ...released.Today.properties,
        answer: {
          oneOf: ["Picked", "Typed", "Unknown"].map((name) => ({
            $ref: `#/components/schemas/${name}`,
          })),
        },
      },
    },
  };
}

describe("An app in a store loses a screen or an action", () => {
  it.each([
    [
      "a required field leaves a nullable object",
      { Exam: { ...exam, properties: { day: exam.properties.day }, required: ["day"] } },
      "exam/stage",
    ],
    ["a required field may be missing", { Exam: { ...exam, required: ["day"] } }, "exam/stage"],
    [
      "a required field may be null",
      {
        Exam: {
          ...exam,
          properties: { ...exam.properties, day: { nullable: true, type: "string" } },
        },
      },
      "exam/day",
    ],
    [
      "a variant loses a field and its schema's name changes",
      renamedChoice({
        ...choice,
        properties: { kind: choice.properties.kind },
        required: ["kind"],
      }),
      "option",
    ],
    ["the API refuses a field it sends", { Start: { ...released.Start, properties: {} } }, "note"],
    [
      "the API asks for a field it doesn't send",
      { Start: { ...released.Start, required: ["note"] } },
      "note",
    ],
  ])("when %s", (_name, schemas, field) => {
    const found = changes(schemas);

    expect(found.map(({ text }) => text).join("\n")).toContain(field);
    expect(found.flatMap((change) => newValues(change))).toStrictEqual([]);
  });

  it("when an operation it calls is gone", () => {
    const [gone] = changes({}, { "/today": {} });

    expect(gone).toMatchObject({ operationId: "getToday" });
  });
});

describe("An app in a store keeps working", () => {
  it.each([
    ["nothing changed", {}],
    [
      "an answer gains a field",
      {
        Exam: {
          ...exam,
          properties: { ...exam.properties, place: { type: "string" } },
          required: ["day", "stage", "place"],
        },
      },
    ],
    ["a variant's schema is renamed", renamedChoice(choice)],
  ])("when %s", (_name, schemas) => {
    expect(changes(schemas)).toStrictEqual([]);
  });
});

describe("The check", () => {
  it("asks how an app in a store reads a value or a variant it doesn't know", () => {
    const drawn = {
      ...typed,
      properties: { kind: { enum: ["drawn"], type: "string" }, text: { type: "string" } },
    };

    const { answer, exam: moment } = released.Today.properties;

    const found = changes({
      Drawn: drawn,
      Exam: {
        ...exam,
        properties: {
          ...exam.properties,
          stage: { enum: ["dayBefore", "examDay", "dayAfter"], type: "string" },
        },
      },
      Today: {
        ...released.Today,
        properties: {
          answer: { oneOf: [...answer.oneOf, { $ref: "#/components/schemas/Drawn" }] },
          exam: moment,
        },
      },
    });

    expect(found.flatMap((change) => newValues(change)).toSorted()).toStrictEqual([
      "kind=drawn",
      "stage=dayAfter",
    ]);
  });

  it("counts an operation an app calls by name or by address, and no other", () => {
    const change = {
      id: "api-path-removed-without-deprecation",
      level: 3,
      operation: "GET",
      operationId: "streamGenerationEvents",
      path: "/generations/{generationId}/events",
      text: "API path removed",
    };

    expect(calls("api.client().streamGenerationEvents(id)", change)).toBe(true);
    expect(calls('.addPathSegments("generations/$id/events")', change)).toBe(true);
    expect(calls("api.client().getGeneration(id)", change)).toBe(false);
  });
});
