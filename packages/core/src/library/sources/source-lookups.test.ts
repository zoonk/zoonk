import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { db, eq, tables } from "@zoonk/db";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { mockDecision, uniqueWord } from "../identity/_test-utils/identity-mocks";
import { SOURCE_READ_VERSION } from "./source-contract";
import { canLookUpSource, isOfficialSite } from "./source-lookup-identity";
import { findStoredSource, readSourceLookup, recordSourceLookup } from "./source-lookups";

const LAW_OPENING =
  "LEI Nº 12.813, DE 16 DE MAIO DE 2013. Dispõe sobre o conflito de interesses no exercício de cargo ou emprego do Poder Executivo federal.";

const FIRST_ARTICLE =
  "Art. 1º As situações que configuram conflito de interesses envolvendo ocupantes de cargo ou emprego no âmbito do Poder Executivo federal regem-se pelo disposto nesta Lei.";

function lawRequest(word: string) {
  return {
    issuer: "BR",
    kind: "law" as const,
    language: "pt",
    name: word,
    officialDomains: ["planalto.gov.br", "camara.leg.br"],
    queries: [],
    searchTerms: [word],
  };
}

function guidelineRequest(word: string) {
  return {
    issuer: "ASRM",
    kind: "guideline" as const,
    language: "en",
    name: word,
    officialDomains: ["asrm.org"],
    queries: [],
    searchTerms: [word],
  };
}

function storedGuideline({
  word,
  ...attrs
}: Parameters<typeof sourceFixture>[0] & { word: string }) {
  return sourceFixture({
    extractedText: `Recurrent pregnancy loss: a committee opinion ${word}. Pregnancy loss is defined as`,
    language: "en",
    mimeType: "text/html",
    readVersion: SOURCE_READ_VERSION,
    structure: { images: 0, pages: null, topic: "guideline" },
    title: `Recurrent pregnancy loss ${word}`,
    url: `https://www.asrm.org/practice-guidance/${word}`,
    validUntil: new Date(Date.now() + 10 * MS_PER_DAY),
    ...attrs,
  });
}

function storedLaw({
  host = "www.planalto.gov.br",
  word,
  ...attrs
}: Parameters<typeof sourceFixture>[0] & { host?: string; word: string }) {
  return sourceFixture({
    extractedText: `${LAW_OPENING}\n${FIRST_ARTICLE}`,
    language: "pt",
    mimeType: "text/html",
    readVersion: SOURCE_READ_VERSION,
    structure: { images: 0, pages: null, topic: "regulation" },
    title: `Lei nº 12.813 ${word}`,
    url: `https://${host}/ccivil_03/lei/${word}.htm`,
    validUntil: new Date(Date.now() + 10 * MS_PER_DAY),
    ...attrs,
  });
}

describe(readSourceLookup, () => {
  it("answers for 30 days, found or not, and counts a law's names written apart as one", async () => {
    const law = lawRequest(uniqueWord());
    const source = await storedLaw({ word: uniqueWord() });

    await expect(readSourceLookup(law)).resolves.toBeNull();

    await recordSourceLookup({ source: law, sourceId: null });

    await expect(readSourceLookup(law)).resolves.toStrictEqual({ sourceId: null });

    await recordSourceLookup({
      source: { ...law, name: ` ${law.name.toUpperCase()}.` },
      sourceId: source.id,
    });

    await expect(readSourceLookup(law)).resolves.toStrictEqual({ sourceId: source.id });

    await db
      .update(tables.sourceLookups)
      .set({ checkedAt: new Date(Date.now() - 31 * MS_PER_DAY) })
      .where(eq(tables.sourceLookups.sourceId, source.id));

    await expect(readSourceLookup(law)).resolves.toBeNull();
  });
});

describe(findStoredSource, () => {
  it("reuses a stored official copy, judged from its opening text", async () => {
    const word = uniqueWord();
    const law = await storedLaw({ word });
    const decision = mockDecision(law.id);

    await expect(findStoredSource({ source: lawRequest(word) })).resolves.toBe(law.id);

    expect(decision.mock.calls[0]?.[0].candidates).toStrictEqual([
      {
        id: law.id,
        item: {
          opening: `${LAW_OPENING} ${FIRST_ARTICLE}`,
          publisher: null,
          title: law.title,
          url: law.url,
        },
      },
    ]);
  });

  it("never offers a copy off the law's official sites or one whose text was cut", async () => {
    const word = uniqueWord();

    const [mirror, cut] = await Promise.all([
      storedLaw({ host: "www.jusbrasil.com.br", word }),
      storedLaw({ extractedText: "Art. 1º ".padEnd(2_000_000, "x"), word }),
    ]);

    mockDecision(mirror.id);

    await expect(findStoredSource({ source: lawRequest(word) })).resolves.toBeNull();
    expect(decideLibraryIdentity).not.toHaveBeenCalled();
    expect(cut.id).not.toBe(mirror.id);
  });

  it("never offers a copy an older reader stored, which cut laws short and kept revoked wording", async () => {
    const word = uniqueWord();
    const law = await storedLaw({ readVersion: 0, word });
    mockDecision(law.id);

    await expect(findStoredSource({ source: lawRequest(word) })).resolves.toBeNull();
    expect(decideLibraryIdentity).not.toHaveBeenCalled();
  });

  it("keeps a guideline cut at the length limit, but never a replaced edition or the one a check replaces", async () => {
    const word = uniqueWord();

    const [current, replaced, cut] = await Promise.all([
      storedGuideline({ word }),
      storedGuideline({ word: `${word}-old` }),
      storedGuideline({
        extractedText: "Recurrent pregnancy loss ".padEnd(2_000_000, "x"),
        word: `${word}-cut`,
      }),
    ]);

    await db
      .update(tables.sources)
      .set({ replacedById: current.id })
      .where(eq(tables.sources.id, replaced.id));

    mockDecision(cut.id);

    await expect(findStoredSource({ source: guidelineRequest(word) })).resolves.toBe(cut.id);

    vi.mocked(decideLibraryIdentity).mockClear();
    mockDecision(current.id);

    await expect(
      findStoredSource({
        replaces: { edition: { opening: null, title: current.title }, sourceId: current.id },
        source: guidelineRequest(word),
      }),
    ).resolves.toBeNull();

    const offered = vi
      .mocked(decideLibraryIdentity)
      .mock.calls.flatMap(([input]) => input.candidates.map((candidate) => candidate.id));

    expect(offered).not.toContain(current.id);
    expect(offered).not.toContain(replaced.id);
  });
});

describe(isOfficialSite, () => {
  it("takes the official domains and their subdomains only", () => {
    const domains = ["planalto.gov.br", "camara.leg.br"];

    expect(
      [
        "https://www.planalto.gov.br/ccivil_03/lei.htm",
        "https://www4.planalto.gov.br/legislacao",
        "https://www2.camara.leg.br/legin/fed/lei/2013/lei.html",
        "https://planalto.gov.br.example.com/lei.htm",
        "https://fakeplanalto.gov.br/lei.htm",
      ].map((url) => isOfficialSite({ domains, url })),
    ).toStrictEqual([true, true, true, false, false]);
  });
});

describe("an official site named with a path", () => {
  it("takes only that agency's pages on the host it shares", () => {
    expect(
      [
        "https://www.gov.br/anpd/pt-br/lgpd.pdf",
        "https://www.gov.br/ANPD",
        "https://www.gov.br/anpd-copia/lgpd.pdf",
        "https://www.gov.br/inep/lgpd.pdf",
        "https://example.com/anpd/lgpd.pdf",
      ].map((url) => isOfficialSite({ domains: ["gov.br/anpd"], url })),
    ).toStrictEqual([true, true, false, false, false]);
  });
});

describe(canLookUpSource, () => {
  it("looks up only a law with a country code or a guideline with a publisher, the text's language and its official sites", () => {
    const law = lawRequest(uniqueWord());
    const guideline = guidelineRequest(uniqueWord());

    expect(
      [
        law,
        { ...law, language: "pt-BR" },
        { ...law, issuer: "BRA" },
        { ...law, issuer: "" },
        { ...law, language: "Portuguese" },
        { ...law, name: " . " },
        { ...law, officialDomains: [] },
        guideline,
        { ...guideline, issuer: " - " },
      ].map((request) => canLookUpSource(request)),
    ).toStrictEqual([true, true, false, false, false, false, false, true, false]);
  });
});
