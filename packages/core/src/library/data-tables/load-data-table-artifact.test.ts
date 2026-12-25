import { randomUUID } from "node:crypto";
import { db, tables } from "@zoonk/db";
import { dataTableFixture, lessonDataTableFixture } from "@zoonk/testing/fixtures/data-tables";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { catalogCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { Response as DocumentResponse, fetch } from "undici";
import { assert, describe, expect, it, vi } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { checkFreshness } from "../exams/check-freshness";
import { recordSourceChangeNotice } from "../sources/source-change-notices";
import { refreshWebSource, storeWebSource } from "../sources/web-sources";
import { loadDataTableArtifact } from "./load-data-table-artifact";

const request = {
  country: "BR",
  geography: "All regions",
  language: "en",
  measure: "Survey participation",
  officialDomains: ["ibge.gov.br"],
  period: "2025",
  population: null,
  publication: "Annual survey",
  publisher: "IBGE",
  queries: ["annual survey participation 2025"],
};

function serveExport(value: number) {
  const rows = Array.from({ length: 4000 }, (_, index) => [
    `Region ${String(index)}. Figures come from the annual survey of registered households and include responses to the full questionnaire.`,
    10,
  ]);

  const body = JSON.stringify([["Region", "Responses"], ...rows, ["South", value]]);

  vi.mocked(fetch).mockImplementation(
    async () => new DocumentResponse(body, { headers: { "content-type": "application/json" } }),
  );
}

describe(loadDataTableArtifact, () => {
  it("flags lessons and questions when a table cell changes past the source text limit", async () => {
    const candidate = {
      artifactUrl: `https://apisidra.ibge.gov.br/values/${randomUUID()}`,
      official: true,
      pageUrl: null,
      reason: "Official export",
      title: "Survey participation by region",
    };

    serveExport(11);

    const reference = await storeWebSource({
      kind: "official",
      language: request.language,
      publisher: request.publisher,
      title: candidate.title,
      topic: "data",
      url: candidate.artifactUrl,
    });

    const artifact = await loadDataTableArtifact({ candidate, request });
    assert(artifact);
    const { sourceHash, sourceId } = artifact;

    expect(artifact.tables[0]?.rows.at(-1)?.[1]?.machine).toBe(11);

    const [{ course, lessons }, user, skill, table] = await Promise.all([
      catalogCourseFixture(),
      userFixture(),
      skillFixture(),
      dataTableFixture({ sourceHash, sourceId }),
    ]);

    const lesson = lessons[0]?.[0];
    assert(lesson);

    const [step, item] = await Promise.all([
      libraryStepFixture({ lessonId: lesson.id }),
      itemFixture({ skillId: skill.id, sourceHash, sourceId }),
      goalFixture({ primaryCourseId: course.id, userId: user.id }),
      lessonDataTableFixture({ dataTableId: table.id, lessonId: lesson.id }),
    ]);

    await db
      .insert(tables.stepSources)
      .values({ contentHash: sourceHash, sourceId, stepId: step.id });

    await expect(refreshWebSource(sourceId)).resolves.toMatchObject({
      source: { contentHash: sourceHash, unnoticedChangedAt: null },
      status: "unchanged",
    });

    serveExport(12);

    await expect(refreshWebSource(sourceId)).resolves.toMatchObject({ status: "changed" });

    await expect(refreshWebSource(reference.id)).resolves.toMatchObject({
      source: { contentHash: reference.contentHash, unnoticedChangedAt: null },
      status: "unchanged",
    });

    const reloaded = await loadDataTableArtifact({ candidate, request });

    expect(reloaded?.tables[0]?.rows.at(-1)?.[1]?.machine).toBe(12);
    expect(reloaded?.documents).toStrictEqual(artifact.documents);

    const checked = await checkFreshness({ target: { kind: "source", sourceId } });
    assert(checked.status === "scheduled" && checked.sourceChange);

    expect(checked.sourceChange.previousHash).toBe(sourceHash);
    expect(checked.sourceChange.contentHash).toBe(reloaded?.sourceHash);

    const notice = await recordSourceChangeNotice({
      contentHash: checked.sourceChange.contentHash,
      fields: ["text"],
      language: checked.sourceChange.language,
      message: "The survey export changed.",
      previousHash: checked.sourceChange.previousHash,
      provenance: generatedProvenance({ generatedAt: new Date() }),
      revision: checked.sourceChange.revision,
      sourceId,
    });

    assert(notice);

    await expect(
      db.query.contentReviewFlags.findMany({
        columns: { itemId: true, lessonId: true },
        where: { noticeId: notice.id },
      }),
    ).resolves.toStrictEqual(
      expect.arrayContaining([
        { itemId: null, lessonId: lesson.id },
        { itemId: item.id, lessonId: null },
      ]),
    );
  });
});
