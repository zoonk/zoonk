import { readFile } from "node:fs/promises";
import { checkCitedFacts } from "@zoonk/ai/tasks/research/check-cited-facts";
import { checkExamReading } from "@zoonk/ai/tasks/research/check-exam-reading";
import {
  type BlueprintExtraction,
  ContentFilteredError,
  extractExamBlueprint,
} from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { extractQuestionFormats } from "@zoonk/ai/tasks/research/extract-question-formats";
import { findDomainShares } from "@zoonk/ai/tasks/research/find-domain-shares";
import { findPartNumbers } from "@zoonk/ai/tasks/research/find-part-numbers";
import { findWrittenTaskSubjects } from "@zoonk/ai/tasks/research/find-written-task-subjects";
import { readSubjectTopics } from "@zoonk/ai/tasks/research/read-subject-topics";
import { buildExamIdentityKey } from "@zoonk/core/library/exams/exam-identity";
import { prisma } from "@zoonk/db";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { hydrateResourceIO, observabilityRevivers } from "workflow/observability";
import { getWorld } from "workflow/runtime";
import { taskResult } from "../_test-utils/recorded-outputs";
import { readNoticeAgainWorkflow } from "../freshness/read-notice-again-workflow";

vi.mock("@zoonk/ai/tasks/research/extract-exam-blueprint", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  extractExamBlueprint: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/research/check-cited-facts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  checkCitedFacts: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/research/extract-question-formats", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  extractQuestionFormats: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/research/find-written-task-subjects", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  findWrittenTaskSubjects: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/research/read-subject-topics", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readSubjectTopics: vi.fn(),
  warmSubjectTopics: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/research/check-exam-reading", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  checkExamReading: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/research/find-domain-shares", () => ({ findDomainShares: vi.fn() }));
vi.mock("@zoonk/ai/tasks/research/find-part-numbers", () => ({ findPartNumbers: vi.fn() }));

vi.mock("@zoonk/ai/tasks/research/source-change-notice", () => ({
  generateSourceChangeNotice: async () => taskResult({ message: "The notice changed." }),
}));

async function readWithTransientFailures() {
  const extraction = JSON.parse(
    await readFile(new URL("_test-fixtures/tcdf-2026-extraction.json", import.meta.url), "utf8"),
  ) as BlueprintExtraction;

  const text = await readFile(
    new URL("_test-fixtures/tcdf-2026-notice.txt", import.meta.url),
    "utf8",
  );

  const source = await sourceFixture({ extractedText: text, mimeType: "text/plain" });

  vi.mocked(extractExamBlueprint)
    .mockReset()
    .mockRejectedValueOnce(new ContentFilteredError("gemini-3.8-flash", "RECITATION", "run"))
    .mockRejectedValueOnce(new Error("Fallback temporarily unavailable"))
    .mockResolvedValue(taskResult(extraction));

  vi.mocked(extractQuestionFormats).mockResolvedValue(taskResult(extraction.formats));
  vi.mocked(findWrittenTaskSubjects).mockResolvedValue(taskResult([]));

  vi.mocked(readSubjectTopics).mockImplementation(async ({ subject }) => {
    const { matrix = [], topicHeadings = [], topics = [] } = extraction.subjects[subject] ?? {};
    return taskResult({ matrix, topicHeadings, topics });
  });

  vi.mocked(checkExamReading)
    .mockRejectedValueOnce(new Error("Reading check unavailable"))
    .mockResolvedValue(taskResult({ missingSubjects: [], statedCounts: [] }));

  return source;
}

describe("blueprint extraction durability", () => {
  it("stores the recovered reading check without replaying the refused model", async () => {
    const source = await readWithTransientFailures();

    vi.mocked(checkCitedFacts).mockImplementation(async ({ facts }) =>
      taskResult({ supportedIds: facts.map((fact) => fact.id) }),
    );

    vi.mocked(findDomainShares).mockResolvedValue(taskResult([]));
    vi.mocked(findPartNumbers).mockResolvedValue(taskResult([]));

    const identity = { country: "BR", name: `TCDF ${source.id}`, ownerId: null, role: null };

    const blueprint = await examBlueprintFixture({
      ...identity,
      identityKey: buildExamIdentityKey(identity),
      sourceId: source.id,
    });

    const run = await start(readNoticeAgainWorkflow, [{ examBlueprintId: blueprint.id }]);

    await expect(run.returnValue).resolves.toMatchObject({ status: "read" });

    await expect(
      prisma.examBlueprint.findUniqueOrThrow({
        select: { edition: true },
        where: { id: blueprint.id },
      }),
    ).resolves.toMatchObject({
      edition: { check: { checkedAt: expect.any(String), problems: expect.any(Array) } },
    });

    expect(checkExamReading).toHaveBeenCalledTimes(2);
    expect(extractExamBlueprint).toHaveBeenCalledTimes(3);
  });

  it("does not retry a safety refusal or pass it to a different reader", async () => {
    const source = await sourceFixture({ extractedText: "Notice", mimeType: "text/plain" });
    const blueprint = await examBlueprintFixture({ sourceId: source.id });

    vi.mocked(extractExamBlueprint).mockRejectedValue(
      new ContentFilteredError("google/gemini-3.8-flash", "SAFETY", "run"),
    );

    const run = await start(readNoticeAgainWorkflow, [{ examBlueprintId: blueprint.id }]);

    await expect(run.returnValue).rejects.toThrow("filtered");
    expect(extractExamBlueprint).toHaveBeenCalledOnce();
  });

  it("retains the extraction when a cited-fact check fails", async () => {
    const source = await readWithTransientFailures();

    vi.mocked(checkCitedFacts).mockRejectedValue(new Error("Fact check unavailable"));
    const blueprint = await examBlueprintFixture({ sourceId: source.id });
    const run = await start(readNoticeAgainWorkflow, [{ examBlueprintId: blueprint.id }]);

    await expect(run.returnValue).rejects.toThrow("Fact check unavailable");

    const world = await getWorld();

    const steps = await world.steps.list({
      pagination: { limit: 100 },
      resolveData: "all",
      runId: run.runId,
    });

    const report = steps.data.find((step) => step.stepName.endsWith("//reportFromWorkflow"));

    if (!report) {
      throw new Error("Missing filter report");
    }

    expect(hydrateResourceIO(report, observabilityRevivers).input).toMatchObject({
      args: [
        "Exam reading stopped by a content filter",
        {
          details: {
            model: "gemini-3.8-flash",
            rawFinishReason: "RECITATION",
            runId: "run",
            sourceId: source.id,
          },
        },
      ],
    });

    const draftStep = steps.data.find(
      (step) =>
        step.stepName.endsWith("//extractBlueprintDraftStep") &&
        step.status === "completed" &&
        Object.hasOwn(hydrateResourceIO(step, observabilityRevivers).output as object, "documents"),
    );

    if (!draftStep) {
      throw new Error("Draft step missing");
    }

    const output = hydrateResourceIO(draftStep, observabilityRevivers).output;

    expect(output).toMatchObject({
      documents: [
        {
          contentHash: expect.any(String),
          id: source.id,
          official: true,
          text: source.extractedText,
          url: source.url,
        },
      ],
    });

    expect(output).toHaveProperty("documents.0");

    const document = (output as { documents: object[] }).documents[0];

    expect(Object.keys(document ?? {}).toSorted()).toStrictEqual([
      "contentHash",
      "id",
      "official",
      "text",
      "url",
    ]);

    expect(vi.mocked(extractExamBlueprint).mock.calls.map(([input]) => input.model)).toStrictEqual([
      undefined,
      "openai/gpt-6-luna",
      "openai/gpt-6-luna",
    ]);

    expect(extractQuestionFormats).toHaveBeenCalledOnce();
    expect(checkExamReading).toHaveBeenCalledTimes(2);

    expect(checkCitedFacts).toHaveBeenCalledWith(
      expect.objectContaining({ facts: expect.any(Array) }),
    );
  });
});
