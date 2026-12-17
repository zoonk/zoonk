import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { type PlanEditInput, interpretPlanEdit } from "./plan-edit-intent";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./plan-edit-intent.prompt.md", () => ({
  default:
    "Changes.{{#exam}} Date.{{/exam}}{{#language}} Activities.{{/language}}{{#written}} Cadence.{{/written}}",
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const changeShape = z.object({
  properties: z.object({
    changes: z.object({
      items: z.object({
        properties: z.object({ kind: z.object({ enum: z.array(z.string()) }) }).loose(),
      }),
    }),
  }),
});

const learnInput: PlanEditInput = {
  areas: ["Mechanics", "Optics"],
  goalKind: "learn",
  language: "en",
  request: "more mechanics",
  targetDate: null,
  today: "2026-09-28",
};

async function readCall(input: PlanEditInput) {
  const { systemPrompt, userPrompt } = await interpretPlanEdit(input);
  const [options] = vi.mocked(generateText).mock.calls[0] ?? [];
  const format = await options?.output?.responseFormat;

  const change = changeShape.parse(format?.type === "json" ? format.schema : null).properties
    .changes.items.properties;

  return {
    fields: Object.keys(change).toSorted(),
    kinds: change.kind.enum,
    systemPrompt,
    userPrompt,
  };
}

describe(interpretPlanEdit, () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ changes: [], leftOut: [], summary: "", understood: false }),
    );
  });

  it("offers a plan without exam, language or lesson context only the changes it can take", async () => {
    const { fields, kinds, systemPrompt, userPrompt } = await readCall(learnInput);

    expect(fields).toStrictEqual(["areas", "bias", "kind", "parts", "start", "topics"]);
    expect(kinds).not.toContain("skipActivities");
    expect(kinds).not.toContain("setWrittenCadence");
    expect(kinds).not.toContain("setTargetDate");
    expect(systemPrompt).toBe("Changes.");
    expect(userPrompt).not.toMatch(/LANGUAGE_FOCUS|TARGET_DATE|WRITTEN_PARTS|EXAM_STRATEGY/u);
  });

  it("offers an exam with a written test its date and the test's cadence", async () => {
    const { fields, kinds, systemPrompt, userPrompt } = await readCall({
      ...learnInput,
      goalKind: "exam",
      targetDate: "2026-11-08",
      writtenParts: ["Essay"],
    });

    expect(fields).toContain("cadence");
    expect(fields).toContain("date");
    expect(kinds).toContain("setWrittenCadence");
    expect(kinds).toContain("setTargetDate");
    expect(kinds).not.toContain("skipActivities");
    expect(systemPrompt).toBe("Changes. Date. Cadence.");
    expect(userPrompt).toContain("WRITTEN_PARTS: Essay");
  });

  it("keeps the number of lessons the learner gave when the words don't carry it", async () => {
    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({
        changes: [
          {
            areas: null,
            bias: null,
            kind: "deepenTopic",
            lessons: null,
            parts: null,
            scope: "lesson",
            start: null,
            topics: null,
          },
        ],
        leftOut: [],
        summary: "",
        understood: true,
      }),
    );

    const { data } = await interpretPlanEdit({
      ...learnInput,
      kind: "deepenTopic",
      lesson: {
        area: "Mechanics",
        finished: false,
        skill: "Newton's laws",
        stepTopic: null,
        title: "Forces",
      },
      lessons: 5,
      request: "Forces",
    });

    expect(data.operations).toMatchObject([{ kind: "deepenTopic", lessons: 5 }]);
  });

  it("offers a language plan its kinds of practice", async () => {
    const { fields, kinds, systemPrompt } = await readCall({ ...learnInput, goalKind: "language" });

    expect(fields).toContain("activities");
    expect(kinds).toContain("skipActivities");
    expect(kinds).not.toContain("setWrittenCadence");
    expect(systemPrompt).toBe("Changes. Activities.");
  });
});
