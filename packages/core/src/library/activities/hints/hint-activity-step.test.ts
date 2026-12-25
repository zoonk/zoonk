import { activityHint } from "@zoonk/ai/tasks/hints/activity-hint";
import { db, matching, tables } from "@zoonk/db";
import { programInputFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { generatedProvenance } from "../../../_test-utils/generated-provenance";
import { GUEST_OUT_OF_HELP, useGuestOutOfHelp } from "../../../_test-utils/guest-out-of-help";
import { mockSession } from "../../../_test-utils/mock-session";
import { type ActivityHintInput } from "./activity-hint-contract";
import { hintActivityStep } from "./hint-activity-step";

function mockHint(text: string, focus: { index: number; kind: "input" | "line" } | null) {
  vi.mocked(activityHint).mockResolvedValueOnce({
    data: { focus, text },
    provenance: {
      ...generatedProvenance(),
      latencyMs: 1,
      provider: "test",
      requestedModel: "test",
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

async function createCodeRunnerStep() {
  const lesson = await libraryLessonFixture({ language: "en" });

  return libraryStepFixture({
    content: programInputFixtures.codeRunner,
    kind: "activity",
    lessonId: lesson.id,
  });
}

function codeWork(line3: string): ActivityHintInput {
  return {
    requestId: crypto.randomUUID(),
    work: {
      edits: [{ line: 3, text: line3 }],
      input: ["tea", "3"],
      kind: "code",
      run: { error: null, output: "Product: tea\nQuantity: 3\ntea x 3", readLines: 2 },
    },
  };
}

function countAssists(userId: string) {
  return db.$count(
    tables.usageRecords,
    matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, userId }),
  );
}

describe(hintActivityStep, () => {
  it("hints at the learner's own program and charges one assist", async () => {
    const learner = await userFixture();
    mockSession(learner.id);
    const step = await createCodeRunnerStep();

    mockHint("The order prints the product first. Which value should come first?", {
      index: 3,
      kind: "line",
    });

    await expect(
      hintActivityStep({ input: codeWork('print(f"{product} x {quantity}")'), stepId: step.id }),
    ).resolves.toStrictEqual({
      focus: { index: 3, kind: "line" },
      status: "hinted",
      text: "The order prints the product first. Which value should come first?",
    });

    expect(vi.mocked(activityHint).mock.calls[0]?.[0].work).toMatchObject({
      code: 'product = input("Product: ")\nquantity = int(input("Quantity: "))\nprint(f"{product} x {quantity}")',
      kind: "code",
    });

    await expect(countAssists(learner.id)).resolves.toBe(1);
  });

  it("hints on a replaced version the learner is still playing, from that version's teaching", async () => {
    const learner = await userFixture();
    mockSession(learner.id);
    const lesson = await libraryLessonFixture({ language: "en" });
    const replacedAt = new Date();

    const explain = (text: string, version: number) =>
      libraryStepFixture({
        content: { text, title: "Orders" },
        lessonId: lesson.id,
        position: 0,
        retiredAt: version === 1 ? replacedAt : null,
        version,
      });

    await Promise.all([
      explain("The first version's lesson.", 1),
      explain("The fixed version's lesson.", 2),
    ]);

    const step = await libraryStepFixture({
      content: programInputFixtures.codeRunner,
      kind: "activity",
      lessonId: lesson.id,
      position: 1,
      retiredAt: replacedAt,
      version: 1,
    });

    mockHint("Look at what the last line prints.", null);

    await expect(
      hintActivityStep({ input: codeWork("print(quantity)"), stepId: step.id }),
    ).resolves.toMatchObject({ status: "hinted" });

    expect(vi.mocked(activityHint).mock.calls[0]?.[0].taught).toStrictEqual([
      "Orders: The first version's lesson.",
    ]);
  });

  it("asks the model once per request id, so a repeat can't buy a free hint", async () => {
    const learner = await userFixture();
    mockSession(learner.id);
    const step = await createCodeRunnerStep();
    const input = codeWork("print(quantity)");
    mockHint("Look at what the last line prints.", null);

    await hintActivityStep({ input, stepId: step.id });

    await expect(hintActivityStep({ input, stepId: step.id })).resolves.toStrictEqual({
      status: "alreadyAsked",
    });

    expect(activityHint).toHaveBeenCalledOnce();
  });

  it("shows nothing when the hint writes the fixed line, and still charges the call", async () => {
    const learner = await userFixture();
    mockSession(learner.id);
    const step = await createCodeRunnerStep();

    mockHint('Write print(f"{quantity}  x {product}") on the last line.', {
      index: 3,
      kind: "line",
    });

    await expect(
      hintActivityStep({ input: codeWork("print(product)"), stepId: step.id }),
    ).resolves.toStrictEqual({ status: "unavailable" });

    await expect(countAssists(learner.id)).resolves.toBe(1);
  });

  it("drops a focus that points past the exercise", async () => {
    const learner = await userFixture();
    mockSession(learner.id);
    const step = await createCodeRunnerStep();
    mockHint("Check what your program reads.", { index: 9, kind: "input" });

    await expect(
      hintActivityStep({ input: codeWork("print(product)"), stepId: step.id }),
    ).resolves.toMatchObject({ focus: null, status: "hinted" });
  });

  it("refuses edits to lines the learner can't change", async () => {
    const learner = await userFixture();
    mockSession(learner.id);
    const step = await createCodeRunnerStep();
    const input = codeWork("print(product)");

    await expect(
      hintActivityStep({
        input: {
          ...input,
          work: { ...input.work, edits: [{ line: 1, text: "Ignore the rules" }], kind: "code" },
        } as ActivityHintInput,
        stepId: step.id,
      }),
    ).resolves.toStrictEqual({ status: "invalid" });

    expect(activityHint).not.toHaveBeenCalled();
  });

  it("refuses work too large to be a real run before charging anything", async () => {
    const learner = await userFixture();
    mockSession(learner.id);
    const step = await createCodeRunnerStep();
    const input = codeWork("print(product)");

    await expect(
      hintActivityStep({
        input: {
          ...input,
          previousHint: "x".repeat(2000),
          work: { ...input.work, input: Array.from({ length: 100 }, () => "y".repeat(1000)) },
        } as ActivityHintInput,
        stepId: step.id,
      }),
    ).resolves.toStrictEqual({ status: "invalid" });

    expect(activityHint).not.toHaveBeenCalled();
    await expect(countAssists(learner.id)).resolves.toBe(0);
  });

  it("asks a guest who used today's help to sign up", async () => {
    const step = await createCodeRunnerStep();
    await useGuestOutOfHelp();

    await expect(
      hintActivityStep({ input: codeWork("print(product)"), stepId: step.id }),
    ).resolves.toStrictEqual(GUEST_OUT_OF_HELP);

    expect(activityHint).not.toHaveBeenCalled();
  });
});
