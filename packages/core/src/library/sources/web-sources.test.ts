import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { buildSourceIdentityKey } from "@zoonk/utils/identity-key";
import { Response as PageResponse, fetch } from "undici";
import { assert, beforeEach, describe, expect, it, vi } from "vitest";
import { holdSourceLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import {
  getCandidateIds,
  mockDecision,
  mockSearchTerms,
  uniqueWord,
} from "../identity/_test-utils/identity-mocks";
import { splitLawArticles } from "./law-articles";
import { hashPreviousReading } from "./parse-document";
import { recordSourceChangeNotice } from "./source-change-notices";
import { citedSourceSelect, toSourceCitation } from "./source-citation";
import { SOURCE_READ_VERSION } from "./source-contract";
import { getOwedSourceChange } from "./unnoticed-changes";
import {
  findWebSourceCopy,
  listReadableSourceIds,
  refreshWebSource,
  storeWebSource,
} from "./web-sources";

function servePage(html: string) {
  vi.mocked(fetch).mockImplementation(
    async () => new PageResponse(html, { headers: { "content-type": "text/html; charset=utf-8" } }),
  );
}

const NOTICE_TEXT = [
  "Edital nº 1 de 2026. O concurso público destina-se ao provimento de vagas no cargo de",
  "analista. As provas objetivas serão constituídas de itens para julgamento, agrupados por",
  "comandos que deverão ser respeitados. O julgamento de cada item será CERTO ou ERRADO.",
].join(" ");

const SCRIPT_PAGE_TEXT = "É necessário habilitar o javascript para ver esta página corretamente.";

const SOURCE_WRITE = /\bsources\b/u;

function newUrl() {
  return `https://example.gov.br/${randomUUID()}`;
}

const EDITAL = { kind: "official", language: "pt", publisher: null, title: "Edital" } as const;

function guidelinePage(year: number) {
  return `<html><body><h1>Recurrent pregnancy loss</h1><p>Recommendations of ${year}: offer progesterone to women with a history of loss and bleeding in early pregnancy.</p></body></html>`;
}

/** Planalto serves its laws in windows-1252 and declares no charset. */
function latin1Page(body: string): Uint8Array {
  return Buffer.from(`<html><body>${body}</body></html>`, "latin1");
}

function serveBytes(bytes: Uint8Array) {
  vi.mocked(fetch).mockImplementation(
    async () => new PageResponse(bytes, { headers: { "content-type": "text/html" } }),
  );
}

function storeLawPage(bytes: Uint8Array) {
  serveBytes(bytes);
  return storeWebSource({ ...EDITAL, topic: "regulation", url: newUrl() });
}

/** As the reader before `readVersion` stored the page: its text and hash, under reader version 0. */
async function storeAsFirstReader({
  bytes,
  sourceId,
  text,
}: {
  bytes: Uint8Array;
  sourceId: string;
  text: string;
}) {
  const contentHash = await hashPreviousReading({
    document: { bytes, contentType: "text/html" },
    version: 0,
  });

  await db
    .update(tables.sources)
    .set({ contentHash, extractedText: text, readVersion: 0 })
    .where(eq(tables.sources.id, sourceId));
}

function noticePage({ questions, token }: { questions: number; token: string }) {
  return `<html><body><input type="hidden" value="${token}"><h1>Edital 2026</h1><p>A prova terá ${questions} questões.</p></body></html>`;
}

describe(findWebSourceCopy, () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it.each([
    { found: true, host: "www.cebraspe.org.br", where: "another address of its site" },
    { found: false, host: "editais.example", where: "another site" },
  ])("takes the Library's copy from $where: $found", async ({ found, host }) => {
    const word = uniqueWord();

    const copy = await sourceFixture({
      extractedText: NOTICE_TEXT,
      language: "pt",
      mimeType: "text/html",
      publisher: "Cebraspe",
      title: `Edital ${word}`,
      url: `https://${host}/${randomUUID()}`,
      visibility: "public",
    });

    mockSearchTerms([word]);
    const decision = mockDecision(copy.id);

    const copyId = await findWebSourceCopy({
      language: "pt",
      publisher: "Cebraspe",
      title: `${word} edital`,
      url: `https://cdn.cebraspe.org.br/${randomUUID()}.pdf`,
    });

    expect(copyId).toBe(found ? copy.id : null);
    expect(getCandidateIds(decision)).toContain(copy.id);
  });

  it("never takes a stored page without text as the copy, so the document found is fetched", async () => {
    const word = uniqueWord();

    await sourceFixture({
      extractedText: SCRIPT_PAGE_TEXT,
      language: "pt",
      mimeType: "text/html",
      publisher: "Cebraspe",
      title: `Edital ${word}`,
      visibility: "public",
    });

    mockSearchTerms([word]);
    const decision = mockDecision(null);

    const copyId = await findWebSourceCopy({
      language: "pt",
      publisher: "Cebraspe",
      title: `${word} edital`,
      url: `https://cdn.cebraspe.org.br/${randomUUID()}.pdf`,
    });

    expect(copyId).toBeNull();
    expect(decision).not.toHaveBeenCalled();
  });

  it("leaves an address the Library already holds to be fetched again, so a republished notice is read fresh", async () => {
    const url = `https://www.cebraspe.org.br/concursos/${randomUUID()}`;

    await sourceFixture({
      identityKey: buildSourceIdentityKey({ contentHash: null, url }),
      language: "pt",
      url,
    });

    const searchSpy = mockSearchTerms([]);

    await expect(
      findWebSourceCopy({ language: "pt", publisher: null, title: "Edital", url }),
    ).resolves.toBeNull();

    expect(searchSpy).not.toHaveBeenCalled();
  });
});

describe(listReadableSourceIds, () => {
  it("keeps the sources a model can read, in the order given", async () => {
    const [notice, scriptPage, scannedPdf, empty] = await Promise.all([
      sourceFixture({ extractedText: NOTICE_TEXT, mimeType: "text/html" }),
      sourceFixture({ extractedText: SCRIPT_PAGE_TEXT, mimeType: "text/html" }),
      sourceFixture({ extractedText: null, mimeType: "application/pdf" }),
      sourceFixture({ extractedText: null, mimeType: "text/html" }),
    ]);

    await expect(
      listReadableSourceIds([scannedPdf.id, scriptPage.id, empty.id, notice.id, randomUUID()]),
    ).resolves.toStrictEqual([scannedPdf.id, notice.id]);

    await expect(listReadableSourceIds([])).resolves.toStrictEqual([]);
  });
});

describe(storeWebSource, () => {
  it("stores a page once per canonical address with its text, validity and the board's reuse policy", async () => {
    const url = `https://www.cebraspe.org.br/concursos/${randomUUID()}/`;
    servePage(noticePage({ questions: 50, token: "a" }));

    const source = await storeWebSource({
      kind: "official",
      language: "pt",
      publisher: "Cebraspe",
      title: "Edital",
      topic: "regulation",
      url: `${url}#inscricoes`,
    });

    const stored = foundRow(await db.query.sources.findFirst({ where: { id: source.id } }));

    expect(stored).toMatchObject({
      identityKey: url.replace("https://www.", "").replace(/\/$/u, ""),
      kind: "official",
      mimeType: "text/html",
      url,
      visibility: "public",
    });

    expect(stored.extractedText).toContain("A prova terá 50 questões.");
    expect(stored.reusePolicy).toMatchObject({ pastQuestions: "allowedWithCitation" });
    expect(stored.validUntil?.getTime()).toBeGreaterThan(Date.now());

    servePage(noticePage({ questions: 50, token: "b" }));

    const again = await storeWebSource({
      kind: "official",
      language: "pt",
      publisher: "Cebraspe",
      title: "Edital",
      topic: "regulation",
      url,
    });

    expect(again.id).toBe(source.id);
    expect(again.contentHash).toBe(source.contentHash);
  });

  it("keeps the first name given to a page stored under its file name when stores race", async () => {
    servePage(noticePage({ questions: 50, token: "a" }));

    const law = { ...EDITAL, topic: "regulation" as const, url: `${newUrl()}/l9784.htm` };
    const source = await storeWebSource({ ...law, title: "L9784" });
    const held = holdSourceLock(source.id);
    const pid = await held.pid;

    const first = storeWebSource({ ...law, title: "Lei nº 9.784, de 29 de janeiro de 1999" });
    await waitForBlockedStatement(pid, /\bsources\b/u);
    const second = storeWebSource({ ...law, title: "Lei do Processo Administrativo" });
    await waitForBlockedStatement(pid, /\bsources\b/u, 2);
    held.release();
    await Promise.all([first, second, held.done]);

    await expect(
      db.query.sources
        .findFirst({ columns: { title: true }, where: { id: source.id } })
        .then(foundRow),
    ).resolves.toStrictEqual({ title: "Lei nº 9.784, de 29 de janeiro de 1999" });
  });

  it("keeps a law longer than an upload whole, down to its last article", async () => {
    const articles = Array.from(
      { length: 4000 },
      (_, index) =>
        `<p>Art. ${index + 1}. ${"O servidor público responde pelos seus atos. ".repeat(4)}</p>`,
    );

    servePage(`<html><body>${articles.join("")}</body></html>`);

    const [law, notice] = await Promise.all([
      storeWebSource({ ...EDITAL, topic: "regulation", url: newUrl() }),
      storeWebSource({ ...EDITAL, topic: "exam", url: newUrl() }),
    ]);

    const [storedLaw, storedNotice] = await Promise.all([
      db.query.sources.findFirst({ where: { id: law.id } }).then(foundRow),
      db.query.sources.findFirst({ where: { id: notice.id } }).then(foundRow),
    ]);

    const lawText = storedLaw.extractedText ?? "";

    expect(lawText.length).toBeGreaterThan(700_000);
    expect(splitLawArticles(lawText).at(-1)?.heading).toBe("Art. 4000");
    expect(storedNotice.extractedText).toHaveLength(500_000);
  });
});

describe(refreshWebSource, () => {
  it("reports unchanged when only the page's markup changed", async () => {
    const url = `https://example.gov.br/${randomUUID()}`;
    servePage(noticePage({ questions: 50, token: "a" }));

    const source = await storeWebSource({
      kind: "official",
      language: "pt",
      publisher: null,
      title: "Edital",
      topic: "exam",
      url,
    });

    const examDate = new Date("2028-04-10T00:00:00Z");

    await db
      .update(tables.sources)
      .set({ validUntil: examDate })
      .where(eq(tables.sources.id, source.id));

    servePage(noticePage({ questions: 50, token: "c" }));

    await expect(refreshWebSource(source.id)).resolves.toMatchObject({
      source: { validUntil: examDate },
      status: "unchanged",
    });
  });

  it("stores a new version, and keeps a law's earlier text until a notice covers the change", async () => {
    servePage(noticePage({ questions: 50, token: "a" }));

    const [exam, law] = await Promise.all([
      storeWebSource({ ...EDITAL, topic: "exam", url: `https://example.gov.br/${randomUUID()}` }),
      storeWebSource({
        ...EDITAL,
        topic: "regulation",
        url: `https://example.gov.br/${randomUUID()}`,
      }),
    ]);

    servePage(noticePage({ questions: 60, token: "d" }));

    await expect(
      Promise.all([refreshWebSource(exam.id), refreshWebSource(law.id)]),
    ).resolves.toMatchObject([{ status: "changed" }, { status: "changed" }]);

    const [storedExam, storedLaw] = await Promise.all(
      [exam.id, law.id].map((id) => db.query.sources.findFirst({ where: { id } }).then(foundRow)),
    );

    expect([storedExam?.extractedText, storedLaw?.extractedText]).toStrictEqual([
      expect.stringContaining("60 questões"),
      expect.stringContaining("60 questões"),
    ]);

    expect(storedExam).toMatchObject({ unnoticedChangedAt: null, unnoticedChanges: null });

    expect(storedLaw).toMatchObject({
      unnoticedChanges: expect.stringContaining("- A prova terá 50 questões."),
      unnoticedFromHash: law.contentHash,
    });
  });

  it("cites a guideline revised at its address without the edition its old text belonged to", async () => {
    servePage(guidelinePage(2022));

    const { id } = await storeWebSource({
      edition: "Update 2022",
      kind: "official",
      language: "en",
      publisher: "ESHRE",
      title: "Recurrent pregnancy loss",
      topic: "guideline",
      url: newUrl(),
    });

    const readCitation = async () =>
      toSourceCitation(
        foundRow(await db.query.sources.findFirst({ ...citedSourceSelect, where: { id } })),
      );

    await expect(readCitation()).resolves.toMatchObject({
      title: "Recurrent pregnancy loss (Update 2022)",
    });

    servePage(guidelinePage(2026));

    await expect(refreshWebSource(id)).resolves.toMatchObject({ status: "changed" });

    await expect(readCitation()).resolves.toMatchObject({ title: "Recurrent pregnancy loss" });
  });

  it("re-reads a law stored by an older reader without telling learners it changed", async () => {
    const page = latin1Page("<p>Art. 1º O prazo é de <s>dez</s> quinze dias.</p>");
    const law = await storeLawPage(page);

    await storeAsFirstReader({
      bytes: page,
      sourceId: law.id,
      text: "Art. 1\uFFFD O prazo \uFFFD de dez quinze dias.",
    });

    await expect(refreshWebSource(law.id)).resolves.toMatchObject({ status: "changed" });

    await expect(
      db.query.sources.findFirst({ where: { id: law.id } }).then(foundRow),
    ).resolves.toMatchObject({
      contentHash: law.contentHash,
      readVersion: SOURCE_READ_VERSION,
      unnoticedChanges: null,
    });
  });

  it("still tells learners a law changed when it changed on its first read by a newer reader", async () => {
    const before = latin1Page("<p>Art. 1º A alíquota é de 1,5%.</p>");
    const law = await storeLawPage(before);

    await storeAsFirstReader({
      bytes: before,
      sourceId: law.id,
      text: "Art. 1\uFFFD A al\uFFFDquota \uFFFD de 1,5%.",
    });

    serveBytes(latin1Page("<p>Art. 1º A alíquota é de 15%.</p>"));
    await refreshWebSource(law.id);

    await expect(
      db.query.sources.findFirst({ where: { id: law.id } }).then(foundRow),
    ).resolves.toMatchObject({
      unnoticedChanges: expect.stringContaining("+ Art. 1º A alíquota é de 15%."),
    });
  });

  it("records the current reader on a law whose text reads the same", async () => {
    servePage(noticePage({ questions: 50, token: "a" }));

    const law = await storeWebSource({ ...EDITAL, topic: "regulation", url: newUrl() });
    await db.update(tables.sources).set({ readVersion: 0 }).where(eq(tables.sources.id, law.id));

    await expect(refreshWebSource(law.id)).resolves.toMatchObject({ status: "unchanged" });

    await expect(
      db.query.sources.findFirst({ where: { id: law.id } }).then(foundRow),
    ).resolves.toMatchObject({ readVersion: SOURCE_READ_VERSION });
  });

  it("keeps what each of two saves at once changed in a law, whichever saves first", async () => {
    const url = `https://example.gov.br/${randomUUID()}`;
    const law = { ...EDITAL, topic: "regulation" as const, url };
    servePage("<p>Art. 1º A alíquota é de 15%.</p>");
    const source = await storeWebSource(law);
    const held = holdSourceLock(source.id);
    const holder = await held.pid;

    servePage("<p>Art. 1º A alíquota é de 17%.</p>");
    const research = storeWebSource(law);
    await waitForBlockedStatement(holder, SOURCE_WRITE);

    servePage("<p>Art. 1º A alíquota é de 15%.</p><p>Art. 2º Declare até maio.</p>");
    const check = refreshWebSource(source.id);
    await waitForBlockedStatement(holder, SOURCE_WRITE, 2);

    held.release();
    await Promise.all([research, check, held.done]);

    const { unnoticedChanges } = foundRow(
      await db.query.sources.findFirst({ where: { id: source.id } }),
    );

    expect(unnoticedChanges).toContain("+ Art. 1º A alíquota é de 17%.");
    expect(unnoticedChanges).toContain("+ Art. 2º Declare até maio.");
  });

  it("flags what was written from a law's old text while its new text waited to be saved", async () => {
    servePage("<p>Art. 1º A alíquota é de 15%.</p>");
    const source = await storeWebSource({ ...EDITAL, topic: "regulation", url: newUrl() });
    const held = holdSourceLock(source.id);
    const holder = await held.pid;

    servePage("<p>Art. 1º A alíquota é de 17%.</p>");
    const check = refreshWebSource(source.id);
    await waitForBlockedStatement(holder, SOURCE_WRITE);

    const skill = await skillFixture();

    const fromOldText = await itemFixture({
      generatedAt: new Date(Date.now() - 1),
      skillId: skill.id,
      sourceId: source.id,
    });

    held.release();
    await Promise.all([check, held.done]);

    const owed = getOwedSourceChange(
      foundRow(await db.query.sources.findFirst({ where: { id: source.id } })),
    );

    assert(owed, "The change should be owed.");

    await recordSourceChangeNotice({
      contentHash: owed.contentHash,
      fields: ["text"],
      language: "pt",
      message: "A lei mudou: a alíquota agora é de 17%.",
      previousHash: owed.previousHash,
      provenance: { generatedAt: new Date(), model: "test", promptVersion: "v1", runId: "r1" },
      revision: owed.revision,
      sourceId: source.id,
    });

    await expect(
      db.$count(tables.contentReviewFlags, eq(tables.contentReviewFlags.itemId, fromOldText.id)),
    ).resolves.toBe(1);
  });
});
