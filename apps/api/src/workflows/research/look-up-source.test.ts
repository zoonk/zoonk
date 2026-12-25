import { randomUUID } from "node:crypto";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import {
  type FoundSourceDocument,
  findOfficialSources,
} from "@zoonk/ai/tasks/research/find-official-sources";
import { generateSourceChangeNotice } from "@zoonk/ai/tasks/research/source-change-notice";
import { generateSourceResearchPlan } from "@zoonk/ai/tasks/research/source-research-plan";
import {
  type SourceToLookUp,
  toSourceLookupKey,
} from "@zoonk/core/library/sources/source-lookup-identity";
import { recordSourceLookup } from "@zoonk/core/library/sources/source-lookups";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { Response as PageResponse, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { taskResult } from "../_test-utils/recorded-outputs";
import { getStartMock } from "../_test-utils/start-mock";
import { lookUpSource } from "./look-up-source";
import { sourceLookupWorkflow } from "./source-lookup-workflow";

const NEWER_EDITION =
  "Recurrent pregnancy loss: a committee opinion (2026). Ultrasound is not required.";

function guidelineToLookUp(attrs: Partial<SourceToLookUp> = {}): SourceToLookUp {
  const word = `zq${randomUUID().replaceAll("-", "").slice(0, 10)}`;

  return {
    issuer: "ASRM",
    kind: "guideline",
    language: "en",
    name: `Recurrent pregnancy loss ${word}`,
    officialDomains: ["asrm.org"],
    queries: [`asrm recurrent pregnancy loss ${word}`],
    searchTerms: [word],
    ...attrs,
  };
}

function guidelineAddress(url: string): FoundSourceDocument {
  return {
    documentType: "other",
    kind: "official",
    publisher: "ASRM",
    reason: "The guideline's current edition",
    title: `Recurrent pregnancy loss: a committee opinion (2026) ${randomUUID()}`,
    url,
  };
}

function findAndServe(documents: FoundSourceDocument[]) {
  vi.mocked(findOfficialSources).mockResolvedValue(
    taskResult({ board: null, documents, searchCalls: 1 }),
  );

  vi.mocked(fetch).mockResolvedValue(
    new PageResponse(NEWER_EDITION, { headers: { "content-type": "text/plain" } }),
  );
}

function findLookup(source: SourceToLookUp) {
  return db.query.sourceLookups.findFirst({ where: { ...toSourceLookupKey(source) } });
}

/** A lesson that reads the guideline's stored edition, checked over 30 days ago. */
async function sharedLessonGuideline(guideline: SourceToLookUp) {
  const [old, lesson] = await Promise.all([
    sourceFixture({
      extractedText:
        "Recurrent pregnancy loss: a committee opinion (2012). Two clinical pregnancies.",
      language: "en",
      readVersion: 1,
      structure: { images: 0, pages: null, topic: "guideline" },
      title: "Evaluation and treatment of recurrent pregnancy loss (2012)",
      url: `https://www.asrm.org/${randomUUID()}`,
    }),
    libraryLessonFixture(),
  ]);

  await recordSourceLookup({ source: guideline, sourceId: old.id });

  await Promise.all([
    db
      .update(tables.sourceLookups)
      .set({ checkedAt: new Date(Date.now() - 31 * 86_400_000) })
      .where(eq(tables.sourceLookups.sourceId, old.id)),
    db
      .insert(tables.lessonSources)
      .values({ articles: [], lessonId: lesson.id, searchTerms: [], sourceId: old.id }),
  ]);

  return { lesson, old };
}

describe(lookUpSource, () => {
  beforeEach(() => {
    vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) =>
      taskResult({ subjects: subjects.map(() => ({ terms: [randomUUID().slice(0, 8)] })) }),
    );

    vi.mocked(decideLibraryIdentity).mockImplementation(async ({ candidates }) => {
      const verdicts = candidates.map((candidate) => ({
        id: candidate.id,
        model: "test/jev",
        probability: 0.9,
      }));

      return { match: verdicts[0] ?? null, verdicts };
    });

    vi.mocked(generateSourceChangeNotice).mockResolvedValue(
      taskResult({ message: "A newer edition replaced this guideline." }),
    );

    getStartMock().mockImplementation(async (_workflow, args) => {
      await sourceLookupWorkflow(...(args as [{ source: SourceToLookUp }]));
      return { runId: `lookup-${randomUUID()}` } as never;
    });
  });

  it("checks a shared guideline a learner's own goal names on the sites it was first found on", async () => {
    const shared = guidelineToLookUp();
    const { lesson, old } = await sharedLessonGuideline(shared);

    const own = {
      ...shared,
      officialDomains: ["guideline-copies.example"],
      queries: ["recurrent pregnancy loss updated edition"],
    };

    findAndServe([guidelineAddress(`https://guideline-copies.example/${randomUUID()}`)]);

    await lookUpSource({ isPrivate: true, source: own });

    const [lookup, link] = await Promise.all([
      findLookup(shared),
      db.query.lessonSources.findFirst({ where: { lessonId: lesson.id } }).then(foundRow),
    ]);

    expect(link.sourceId).toBe(old.id);

    expect(lookup).toMatchObject({
      searchPlan: {
        officialDomains: shared.officialDomains,
        queries: shared.queries,
        searchTerms: shared.searchTerms,
      },
      sourceId: old.id,
    });

    expect(vi.mocked(findOfficialSources).mock.calls[0]?.[0].plan).toMatchObject({
      officialDomains: shared.officialDomains,
      queries: shared.queries,
    });
  });

  it("looks up no guideline a learner's own goal names first", async () => {
    const own = guidelineToLookUp({ officialDomains: ["guideline-copies.example"] });
    findAndServe([guidelineAddress(`https://guideline-copies.example/${randomUUID()}`)]);

    await expect(lookUpSource({ isPrivate: true, source: own })).resolves.toBeNull();

    const [lookup, stored] = await Promise.all([
      findLookup(own),
      db.$count(
        tables.sources,
        matching.sources({ url: { like: "https://guideline-copies.example/%" } }),
      ),
    ]);

    expect(lookup).toBeUndefined();
    expect(stored).toBe(0);
    expect(findOfficialSources).not.toHaveBeenCalled();
  });

  it("looks up a guideline shared content names first and keeps its search plan", async () => {
    const shared = guidelineToLookUp();
    const address = `https://www.asrm.org/practice-guidance/${randomUUID()}`;
    findAndServe([guidelineAddress(address)]);

    const sourceId = await lookUpSource({ isPrivate: false, source: shared });

    const [lookup, source] = await Promise.all([
      findLookup(shared),
      db.query.sources.findFirst({ where: { id: sourceId ?? "" } }).then(foundRow),
    ]);

    expect(source.url).toBe(address);

    expect(lookup).toMatchObject({
      searchPlan: { officialDomains: shared.officialDomains, queries: shared.queries },
      sourceId,
    });
  });

  it("looks up a law a learner's own goal names on the sites planned from its name alone", async () => {
    const word = `zq${randomUUID().replaceAll("-", "").slice(0, 10)}`;

    const own: SourceToLookUp = {
      issuer: "BR",
      kind: "law",
      language: "pt",
      name: `Lei nº 12.813/2013 ${word}`,
      officialDomains: ["law-copies.example"],
      queries: ["lei 12.813 law-copies.example"],
      searchTerms: ["law-copies.example"],
    };

    const planned = {
      officialDomains: ["planalto.gov.br"],
      queries: [`lei 12.813 ${word}`],
      searchTerms: [word],
    };

    vi.mocked(generateSourceResearchPlan).mockResolvedValue(
      taskResult({ ...planned, country: "BR", language: "pt", name: own.name, product: null }),
    );

    const copy = `https://law-copies.example/${randomUUID()}`;
    const official = `https://www.planalto.gov.br/${randomUUID()}`;
    findAndServe([guidelineAddress(copy), guidelineAddress(official)]);

    const sourceId = await lookUpSource({ isPrivate: true, source: own });

    const [lookup, source, stored] = await Promise.all([
      findLookup(own),
      db.query.sources.findFirst({ where: { id: sourceId ?? "" } }).then(foundRow),
      db.$count(tables.sources, eq(tables.sources.url, copy)),
    ]);

    expect(source.url).toBe(official);
    expect(stored).toBe(0);
    expect(lookup).toMatchObject({ searchPlan: planned, sourceId });

    expect(
      JSON.stringify([
        vi.mocked(generateSourceResearchPlan).mock.calls,
        vi.mocked(findOfficialSources).mock.calls[0]?.[0].plan,
      ]),
    ).not.toContain("law-copies.example");
  });
});
