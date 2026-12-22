import { describe, expect, it } from "vitest";
import { calls, contractChanges, question, sourceWords } from "./store-contract.mts";

const stage = { enum: ["dayBefore", "examDay"], type: "string" };

const choice = {
  additionalProperties: false,
  properties: { kind: { enum: ["choice"], type: "string" }, option: { type: "string" } },
  required: ["kind", "option"],
  type: "object",
};

const typed = {
  additionalProperties: false,
  properties: { kind: { enum: ["typed", "spoken"], type: "string" }, text: { type: "string" } },
  required: ["kind", "text"],
  type: "object",
};

const unknown = {
  properties: {
    kind: { enum: ["choice", "typed", "spoken", "__unknown_api_union_tag__"], type: "string" },
  },
  required: ["kind"],
  type: "object",
};

const exam = {
  additionalProperties: false,
  properties: {
    day: { type: "string" },
    place: { type: "string" },
    stage,
    tips: { items: { type: "string" }, minItems: 2, type: "array" },
  },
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

const ALWAYS_NULL = { enum: [null], nullable: true, type: "string" };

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
  return contractChanges({
    current: contract({ ...released, ...schemas }, paths),
    released: contract(released),
  });
}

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
      {
        Exam: { ...exam, properties: { ...exam.properties, stage: undefined }, required: ["day"] },
      },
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
    [
      "a field that was never null always is",
      { Exam: { ...exam, properties: { ...exam.properties, day: ALWAYS_NULL } } },
      "exam/day",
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
    expect(found.map((change) => question(change)).filter(Boolean)).toStrictEqual([]);
  });

  it("when an operation it calls is gone, or succeeds with a status it doesn't know", () => {
    const [gone] = changes({}, { "/today": {} });
    const today = { content: content("Today"), description: "Today" };

    const status = changes(
      {},
      { "/today": { get: { operationId: "getToday", responses: { "200": today, "202": today } } } },
    ).find(({ operation }) => operation === "GET");

    expect(gone).toMatchObject({ operationId: "getToday" });
    expect(status && question(status)).toBeNull();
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
          properties: { ...exam.properties, room: { type: "string" } },
          required: ["day", "stage", "room"],
        },
      },
    ],
    ["a variant's schema is renamed", renamedChoice(choice)],
    [
      "a field that could be null always is",
      {
        Today: {
          ...released.Today,
          properties: { ...released.Today.properties, exam: ALWAYS_NULL },
        },
      },
    ],
  ])("when %s", (_name, schemas) => {
    expect(changes(schemas)).toStrictEqual([]);
  });
});

describe("Someone reads the release's code", () => {
  const drawn = {
    ...typed,
    properties: { kind: { enum: ["drawn"], type: "string" }, text: { type: "string" } },
  };

  const { answer, exam: moment } = released.Today.properties;

  it.each([
    [
      "an answer gains a value",
      {
        Exam: {
          ...exam,
          properties: {
            ...exam.properties,
            stage: { ...stage, enum: [...stage.enum, "dayAfter"] },
          },
        },
      },
      "stage=dayAfter",
    ],
    [
      "a variant with several values gains one",
      {
        Typed: {
          ...typed,
          properties: {
            ...typed.properties,
            kind: { enum: ["typed", "spoken", "sung"], type: "string" },
          },
        },
      },
      "kind=sung",
    ],
    [
      "an answer gains a variant",
      {
        Drawn: drawn,
        Today: {
          ...released.Today,
          properties: {
            answer: { oneOf: [...answer.oneOf, { $ref: "#/components/schemas/Drawn" }] },
            exam: moment,
          },
        },
      },
      "kind=drawn",
    ],
    [
      "a list may be shorter",
      {
        Exam: {
          ...exam,
          properties: { ...exam.properties, tips: { ...exam.properties.tips, minItems: 1 } },
        },
      },
      "tips minItems",
    ],
    [
      "an optional field goes, which a rename does too",
      { Exam: { ...exam, properties: { ...exam.properties, place: undefined } } },
      "place removed",
    ],
  ])("when %s", (_name, schemas, asked) => {
    expect(changes(schemas).map((change) => question(change))).toStrictEqual([asked]);
  });
});

describe("An operation counts", () => {
  const change = {
    id: "api-path-removed-without-deprecation",
    level: 3,
    operation: "GET",
    operationId: "exportMock",
    path: "/mocks/{blockId}/export",
    text: "API path removed",
  };

  it("when an app calls it by name, or by an address it builds in pieces", () => {
    const pieces = sourceWords(
      '.addPathSegment("mocks").addPathSegment(id).addPathSegment("export")',
    );

    expect(calls(sourceWords("api.client().exportMock(id)"), change)).toBe(true);
    expect(calls(pieces, change)).toBe(true);
    expect(question(change)).toBe("operation removed");
    expect(calls(sourceWords("api.client().getMock(id)"), change)).toBe(false);
  });
});
