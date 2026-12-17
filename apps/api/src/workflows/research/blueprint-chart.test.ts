import { checkCitedFacts } from "@zoonk/ai/tasks/research/check-cited-facts";
import { checkExamReading } from "@zoonk/ai/tasks/research/check-exam-reading";
import { extractExamBlueprint } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { extractQuestionFormats } from "@zoonk/ai/tasks/research/extract-question-formats";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { blueprintExtraction } from "../../../../../packages/core/src/library/exams/_test-utils/blueprint-extraction";
import { taskResult } from "../_test-utils/recorded-outputs";
import { extractBlueprint } from "./steps/extract-blueprint-step";

describe(extractBlueprint, () => {
  it("keeps the notice first and credits a verified score chart to the second source", async () => {
    const heading = "Physics 2027. Grade 2 to 5. Grade 3 passes.";
    const rows = "Raw points to grade: 0–2 = 2, 3–4 = 3, 5–6 = 4, 7 = 5.";

    const chart = await sourceFixture({
      extractedText: rows,
      kind: "official",
      mimeType: "text/plain",
    });

    const notice = await sourceFixture({
      extractedText: heading,
      kind: "secondary",
      mimeType: "text/plain",
    });

    const base = blueprintExtraction();
    const mock = base.mock!;
    const passages = [{ document: 1, passage: heading }];
    const scores = [2, 2, 2, 3, 3, 4, 4, 5];

    const scale = {
      fromPercent: null,
      max: 5,
      min: 2,
      name: null,
      passScore: 3,
      step: 1,
      table: { passages: [{ document: 2, passage: rows }], rawMax: 7, scores, year: 2027 },
    };

    const extraction = blueprintExtraction({
      edition: { ...base.edition, passages, year: 2027 },
      mock: { ...mock, passages, scoring: { ...mock.scoring, method: "scaled", scale } },
      subjects: [],
    });

    vi.mocked(extractExamBlueprint).mockResolvedValue(taskResult(extraction));
    vi.mocked(extractQuestionFormats).mockResolvedValue(taskResult([]));

    vi.mocked(checkExamReading).mockResolvedValue(
      taskResult({ missingSubjects: [], statedCounts: [] }),
    );

    vi.mocked(checkCitedFacts).mockImplementation(async ({ facts }) =>
      taskResult({
        supportedIds: facts.filter(({ id }) => id !== "mock.scoring.scale").map(({ id }) => id),
      }),
    );

    const { content } = await extractBlueprint({
      analytics: { contentScope: "shared" },
      background: false,
      exam: "Physics",
      shared: true,
      sourceIds: [notice.id, chart.id],
    });

    expect(content.edition).toMatchObject({
      annexHashes: { [chart.id]: chart.contentHash },
      noticeUrl: notice.url,
      sourceHash: notice.contentHash,
      sourceIds: [notice.id, chart.id],
    });

    expect(content.structure.mock?.scoring.scale).toMatchObject({
      passScore: null,
      table: { citations: [{ passage: rows, sourceId: chart.id }], scores, year: 2027 },
    });
  });
});
