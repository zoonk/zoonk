import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { prepareContract } from "../../apps/api/contract/project.mts";
import { calls, contractChanges, markUnknownValues, sourceWords } from "./contract-changes.mts";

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
  return {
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
  };
}

function changes(
  schemas: Record<string, unknown>,
  paths?: Record<string, unknown>,
  unknownValues?: string[],
) {
  return contractChanges({
    current: contract({ ...released, ...schemas }, paths),
    released: contract(released),
    unknownValues,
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

function answerOf(kind: string, fields: object = {}) {
  return {
    additionalProperties: false,
    properties: { kind: { enum: [kind], type: "string" }, ...fields },
    required: ["kind"],
    type: "object",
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
    [
      "the API asks for a field it doesn't send",
      { Start: { ...released.Start, required: ["note"] } },
      "note",
    ],
  ])("when %s", async (_name, schemas, field) => {
    const found = await changes(schemas);

    expect(found.map(({ text }) => text).join("\n")).toContain(field);
    expect(found.map(({ asked }) => asked).filter(Boolean)).toStrictEqual([]);
  });

  it("when an operation it calls is gone, or succeeds with a status it doesn't know", async () => {
    const [gone] = await changes({}, { "/today": {} });
    const today = { content: content("Today"), description: "Today" };

    const found = await changes(
      {},
      { "/today": { get: { operationId: "getToday", responses: { "200": today, "202": today } } } },
    );

    expect(gone).toMatchObject({ asked: "operation removed", operationId: "getToday" });
    expect(found.find(({ operation }) => operation === "GET")).toMatchObject({ asked: null });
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
  ])("when %s", async (_name, schemas) => {
    await expect(changes(schemas)).resolves.toStrictEqual([]);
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
      "Exam.stage=dayAfter",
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
      "Typed.kind=sung",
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
      "Today.answer kind=drawn",
    ],
    [
      "a list may be shorter",
      {
        Exam: {
          ...exam,
          properties: { ...exam.properties, tips: { ...exam.properties.tips, minItems: 1 } },
        },
      },
      "Exam.tips minItems",
    ],
    [
      "an optional field goes, which a rename does too",
      { Exam: { ...exam, properties: { ...exam.properties, place: undefined } } },
      "Exam.place removed",
    ],
  ])("when %s", async (_name, schemas, asked) => {
    const found = await changes(schemas);

    expect(found.map((change) => change.asked)).toStrictEqual([asked]);
  });

  it("when a body becomes required, which breaks an app that leaves it out", async () => {
    const { get, post } = contract({}).paths["/today"];
    const requestBody = { ...post.requestBody, required: true };

    const found = await contractChanges({
      current: contract(released, { "/today": { get, post: { ...post, requestBody } } }),
      released: contract(released),
    });

    expect(found.map(({ asked }) => asked)).toStrictEqual(["request body became required"]);
  });

  it("when a list a request sends gets a limit, which breaks an app that sends more", async () => {
    const { get, post } = contract({}).paths["/today"];

    const sending = (limit: object) => {
      const schema = {
        properties: { matches: { items: { type: "integer" }, type: "array", ...limit } },
        type: "object",
      };

      const requestBody = { content: { "application/json": { schema } } };
      return contract(released, { "/today": { get, post: { ...post, requestBody } } });
    };

    const found = await contractChanges({
      current: sending({ maxItems: 50 }),
      released: sending({}),
    });

    expect(found.map(({ asked }) => asked)).toStrictEqual(["request matches maxItems 50"]);
  });

  it("when the API refuses a field or a kind of answer, which breaks an app that still sends it", async () => {
    const { get, post } = contract({}).paths["/today"];

    const sending = (oneOf: object[]) => {
      const schema = { properties: { answer: { oneOf } }, type: "object" };
      const requestBody = { content: { "application/json": { schema } } };
      return contract(released, { "/today": { get, post: { ...post, requestBody } } });
    };

    const picks = { picks: { type: "string" } };

    const found = await contractChanges({
      current: sending([answerOf("choice"), answerOf("number")]),
      released: sending([
        answerOf("choice"),
        answerOf("number", picks),
        answerOf("grid"),
        answerOf("scene"),
      ]),
    });

    const refused = await changes({ Start: { ...released.Start, properties: {} } });

    expect(refused.map(({ asked }) => asked)).toStrictEqual(["request note removed"]);

    expect(new Set(found.map(({ asked }) => asked))).toStrictEqual(
      new Set(["request answer kind=grid, kind=scene removed", "request picks removed"]),
    );
  });

  it("when one error takes another's place, which an app that acts on the first ignores", async () => {
    const { get, post } = contract({}).paths["/today"];

    const answering = (status: string) =>
      contract(released, {
        "/today": {
          get: { ...get, responses: { ...get.responses, [status]: { description: "Refused" } } },
          post,
        },
      });

    const found = await contractChanges({ current: answering("403"), released: answering("401") });

    expect(found.map(({ asked }) => asked)).toStrictEqual(["401 removed"]);
  });

  it("only about the fields and unions the app wasn't shown to handle", async () => {
    const schemas = {
      Drawn: drawn,
      Exam: {
        ...exam,
        properties: { ...exam.properties, stage: { ...stage, enum: [...stage.enum, "dayAfter"] } },
      },
      Today: {
        ...released.Today,
        properties: {
          answer: { oneOf: [...answer.oneOf, { $ref: "#/components/schemas/Drawn" }] },
          exam: moment,
        },
      },
    };

    const stageHandled = await changes(schemas, {}, ["Exam.stage"]);
    const bothHandled = await changes(schemas, {}, ["Exam.stage", "Today.answer"]);

    expect(stageHandled.map(({ asked }) => asked)).toStrictEqual(["Today.answer kind=drawn"]);
    expect(bothHandled).toStrictEqual([]);
  });
});

describe("An app in a store reads a stream or a push", () => {
  const progress = {
    additionalProperties: false,
    properties: { step: { type: "string" }, title: { type: "string" } },
    required: ["step"],
    type: "object",
  };

  const push = {
    additionalProperties: false,
    properties: { goalId: { type: "string" }, type: { enum: ["study_reminder"], type: "string" } },
    required: ["goalId", "type"],
    type: "object",
  };

  const stream = {
    "/events": {
      get: {
        operationId: "streamEvents",
        responses: {
          "200": {
            content: { "text/event-stream": { schema: { type: "string" } } },
            description: "Events",
          },
        },
        "x-events": "Progress",
      },
    },
  };

  const before = contract({ ...released, Progress: progress, StudyReminderPush: push }, stream);

  it.each([
    [
      "an event's required field is renamed",
      { Progress: { ...progress, properties: { stage: { type: "string" } }, required: ["stage"] } },
      "`step`",
    ],
    [
      "an event's optional field is renamed",
      { Progress: { ...progress, properties: { step: { type: "string" } } } },
      "`title`",
    ],
    [
      "a push loses a key",
      {
        StudyReminderPush: {
          ...push,
          properties: { type: push.properties.type },
          required: ["type"],
        },
      },
      "`goalId`",
    ],
  ])("and loses it when %s", async (_name, schemas, field) => {
    const current = contract(
      { ...released, Progress: progress, StudyReminderPush: push, ...schemas },
      stream,
    );

    const found = await contractChanges({ current, released: before });

    expect(found.map(({ text }) => text).join("\n")).toContain(field);
    expect(found.every((change) => calls(new Set(), change))).toBe(true);
  });

  it.each([
    ["it comes as JSON", { "200": { content: content("Progress"), description: "Events" } }],
    ["nothing says it still comes", {}],
  ])("and loses it when %s, whatever its events", async (_name, responses) => {
    const current = contract(before.components.schemas, {
      "/events": { get: { ...stream["/events"].get, responses } },
    });

    const found = await contractChanges({ current, released: before });

    expect(found.map(({ asked }) => asked)).toStrictEqual([null]);
  });

  it("and keeps working when events gain a field, or a stream it never read documents its own", async () => {
    const current = contract(
      {
        ...released,
        Progress: { ...progress, properties: { ...progress.properties, at: { type: "integer" } } },
        StudyReminderPush: push,
      },
      stream,
    );

    const { "x-events": _events, ...get } = stream["/events"].get;
    const undocumented = contract(before.components.schemas, { "/events": { get } });

    await expect(contractChanges({ current, released: before })).resolves.toStrictEqual([]);
    await expect(contractChanges({ current, released: undocumented })).resolves.toStrictEqual([]);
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
    expect(calls(sourceWords("api.client().getMock(id)"), change)).toBe(false);
  });
});

function checkpoint(formats: string[]) {
  return {
    Checkpoint: {
      properties: {
        questions: {
          items: {
            properties: {
              format: { enum: formats, type: "string" },
              grade: { enum: formats, type: "string" },
            },
            required: ["format", "grade"],
            type: "object",
          },
          type: "array",
        },
      },
      required: ["questions"],
      type: "object",
    },
  };
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

describe("The fields an app handles any new value of", () => {
  it("takes a new value of one nested in a list, and asks about the field beside it", async () => {
    const paths = {
      "/checkpoint": {
        get: {
          operationId: "getCheckpoint",
          responses: {
            200: {
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/Checkpoint" } },
              },
              description: "OK",
            },
          },
        },
      },
    };

    const added = await contractChanges({
      current: contract({ ...released, ...checkpoint(["choice", "drawing"]) }, paths),
      released: contract({ ...released, ...checkpoint(["choice"]) }, paths),
      unknownValues: ["Checkpoint.questions.format"],
    });

    expect(added.map(({ asked }) => asked)).toStrictEqual(["Checkpoint.questions.grade=drawing"]);
  });

  it.each(["android", "apple"])("exist in the contract, for %s", (app) => {
    const openapi = z
      .record(z.string(), z.unknown())
      .parse(readJson("apps/api/contract/openapi.json"));

    const prepared = z.record(z.string(), z.unknown()).parse(prepareContract(openapi, "android"));
    const fields = z.array(z.string()).parse(readJson(`apps/${app}/unknown-values.json`));

    expect(markUnknownValues(prepared, fields)).toStrictEqual([]);
  });
});
