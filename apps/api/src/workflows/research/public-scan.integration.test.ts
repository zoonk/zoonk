import { readFile } from "node:fs/promises";
import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { extractExamBlueprint } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { findExamDays } from "@zoonk/ai/tasks/research/find-exam-days";
import { extractBlueprintDraft } from "@zoonk/core/library/exams/extract-blueprint";
import { db, foundRow } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { Response as PageResponse, fetch } from "undici";
import { assert, describe, expect, it, vi } from "vitest";
import { keepPrivateBlobsInMemory } from "../../../../../packages/core/src/_test-utils/blob-uploads";
import { blueprintExtraction } from "../../../../../packages/core/src/library/exams/_test-utils/blueprint-extraction";
import { taskResult } from "../_test-utils/recorded-outputs";
import {
  findExamDaysStep,
  recordExamDaysStep,
  storeExamDaysSourceStep,
} from "./steps/exam-days-step";

vi.mock("@zoonk/ai/tasks/research/extract-exam-blueprint", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  extractExamBlueprint: vi.fn(),
}));

vi.mock("undici", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetch: vi.fn(),
}));

vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  get: vi.fn(),
  put: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/material/transcribe-material", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  transcribeMaterial: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/research/find-exam-days", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  findExamDays: vi.fn(),
}));

describe("a scanned timetable", () => {
  it("lets the timetable lookup quote a scanned page and the recorder verify that same reading", async ({
    onTestFinished,
  }) => {
    keepPrivateBlobsInMemory();

    const bytes = await readFile(
      new URL(
        "../../../../../packages/core/src/library/sources/_test-fixtures/typed-with-scan.pdf",
        import.meta.url,
      ),
    );

    const url = `https://example.gov/file/pdf?id=${crypto.randomUUID()}`;

    vi.mocked(fetch)
      .mockResolvedValueOnce(new PageResponse(null, { headers: { location: url }, status: 302 }))
      .mockImplementation(
        async () =>
          new PageResponse(bytes, { headers: { "content-type": "application/octet-stream" } }),
      );

    const heading = "Расписание ЕГЭ 2026 года";
    const line = "4 июня (четверг) – физика";
    const passage = `${heading} … ${line}`;

    vi.mocked(transcribeMaterial).mockResolvedValue(
      taskResult({ missingWriting: false, text: `${heading}\n${line}` }),
    );

    vi.mocked(findExamDays).mockImplementation(async ({ readPage }) => {
      const page = await readPage(url.replace("https:", "http:"));

      expect(page).toMatchObject({
        kind: "page",
        text: `Biology notes\f${heading}\n${line}\fCell division`,
        url,
      });

      return taskResult({
        dates: [{ date: "2026-06-04", label: "Физика", passage }],
        oneDatePerCandidate: false,
        source: { title: heading, url },
        status: "official" as const,
      });
    });

    const { finding, scan } = await findExamDaysStep({
      analytics: { contentScope: "shared" },
      lookup: { board: null, country: "RU", exam: "ЕГЭ, Физика", language: "ru", year: 2026 },
      weekly: false,
    });

    assert(finding.source);

    const sourceId = await storeExamDaysSourceStep({
      language: "ru",
      scan,
      source: finding.source,
    });

    assert(sourceId);
    vi.mocked(extractExamBlueprint).mockResolvedValue(taskResult(blueprintExtraction()));

    const draft = await extractBlueprintDraft({
      analytics: { contentScope: "shared" },
      background: false,
      exam: "ЕГЭ, Физика",
      shared: true,
      sourceIds: [sourceId],
    });

    assert(draft && !draft.filtered);

    expect(draft.documents[0]?.text).toContain(line);

    expect(vi.mocked(extractExamBlueprint).mock.calls[0]?.[0].documents[0]?.file?.mediaType).toBe(
      "application/pdf",
    );

    const blueprint = await examBlueprintFixture({
      edition: {
        check: null,
        citations: [],
        dates: [],
        noticeUrl: url,
        questionCount: null,
        sourceHash: null,
        timeZone: null,
        year: 2026,
      },
      language: "ru",
      name: "ЕГЭ, Физика",
    });

    vi.useFakeTimers({ toFake: ["Date"] });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    vi.setSystemTime(new Date("2026-01-01"));
    await recordExamDaysStep({ examBlueprintId: blueprint.id, finding, sourceId });

    const saved = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: blueprint.id } }),
    );

    expect(saved.edition).toMatchObject({
      dates: [{ citation: { passage, sourceId }, date: "2026-06-04" }],
    });

    expect(transcribeMaterial).toHaveBeenCalledOnce();
  });
});
