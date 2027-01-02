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
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { Response as PageResponse, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { guidelineToLookUp, sharedLessonGuideline } from "../_test-utils/shared-guideline";
import { getStartMock } from "../_test-utils/start-mock";
import { lookUpSource } from "./look-up-source";
import { sourceLookupWorkflow } from "./source-lookup-workflow";

const NEWER_EDITION =
  "Recurrent pregnancy loss: a committee opinion (2026). Ultrasound is not required.";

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

const LAW_TEXT =
  "Art. 1º Esta Lei dispõe sobre o conflito de interesses no Poder Executivo federal.";

function findAndServe(documents: FoundSourceDocument[], text = NEWER_EDITION) {
  vi.mocked(findOfficialSources).mockResolvedValue(
    taskResult({ board: null, documents, searchCalls: 1 }),
  );

  vi.mocked(fetch).mockResolvedValue(
    new PageResponse(text, { headers: { "content-type": "text/plain" } }),
  );
}

function findLookup(source: SourceToLookUp) {
  return db.query.sourceLookups.findFirst({ where: { ...toSourceLookupKey(source) } });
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
    findAndServe([guidelineAddress(copy), guidelineAddress(official)], LAW_TEXT);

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

  it("doesn't take a site's menu for the law its script loads", async () => {
    const word = `zq${randomUUID().replaceAll("-", "").slice(0, 10)}`;

    findAndServe(
      [guidelineAddress(`https://statutes.capitol.texas.gov/${randomUUID()}`)],
      "Texas Constitution and Statutes. Select Code. Occupations Code. Penal Code. Property Code.",
    );

    await expect(
      lookUpSource({
        isPrivate: false,
        source: {
          issuer: "US",
          kind: "law",
          language: "en",
          name: `Texas Occupations Code ${word}`,
          officialDomains: ["statutes.capitol.texas.gov"],
          queries: [`texas occupations code ${word}`],
          searchTerms: [word],
        },
      }),
    ).resolves.toBeNull();
  });
});
