import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { findOfficialSources } from "./find-official-sources";
import { type ReadPage } from "./read-page-tool";
import { type ExamResearchPlan } from "./research-plan";
import type * as SearchTools from "./research-search-tools";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./find-official-sources.prompt.md", () => ({
  default: "Find the documents.\n{{#unreadable}}\nFind copies on other sites.\n{{/unreadable}}\n",
}));

vi.mock("./research-search-tools", async (importOriginal) => ({
  ...(await importOriginal<typeof SearchTools>()),
  buildResearchSearchTools: vi.fn(() => ({})),
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const readPage = vi.fn<ReadPage>();

function boardDocument(documentType: string, index: number) {
  return {
    documentType,
    kind: "official",
    publisher: "Board",
    reason: "Current edition",
    title: `${documentType} ${index}`,
    url: `https://board.example.org/${documentType}-${index}.pdf`,
  };
}

/** The model reads `page` once, then returns `documents`; only search found board.example.org. */
async function searchReadingPage({
  documents,
  page,
}: {
  documents: ReturnType<typeof boardDocument>[];
  page: string;
}) {
  vi.mocked(generateText).mockImplementation(async ({ tools }) => {
    const input = { url: page };

    const output = await tools?.read_page?.execute?.(input as never, {
      context: {},
      messages: [],
      toolCallId: "1",
    });

    const result = createGenerateTextResult({ board: "Board", documents, officialFound: true });

    const step = {
      ...result.finalStep,
      toolCalls: [{ input, toolName: "read_page" }],
      toolResults: [{ input, output, toolName: "read_page" }],
    };

    return { ...result, sources: [{ url: "https://board.example.org/" }], steps: [step] } as never;
  });

  return findOfficialSources({
    plan: { country: "RU", name: "ЕГЭ", officialDomains: ["fipi.ru"], queries: ["ЕГЭ физика"] },
    readPage,
    topic: "exam",
  });
}

function readPlan(userPrompt: string): unknown {
  return JSON.parse(userPrompt.slice(userPrompt.indexOf("PLAN:\n") + "PLAN:\n".length));
}

describe(findOfficialSources, () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ documents: [], officialFound: false }),
    );
  });

  it("sends only the plan fields search reads, as the eval does", async () => {
    const plan: ExamResearchPlan = {
      board: "FGV",
      classTest: false,
      country: "BR",
      edition: "47",
      language: "pt",
      name: "OAB Exame de Ordem Unificado",
      officialDomains: ["oab.fgv.br"],
      queries: ["edital 47 exame de ordem"],
      role: "1ª fase",
      searchTerms: ["OAB", "Exame de Ordem"],
    };

    const { userPrompt } = await findOfficialSources({ plan, readPage, topic: "exam" });

    expect(readPlan(userPrompt)).toStrictEqual({
      board: "FGV",
      country: "BR",
      edition: "47",
      name: "OAB Exame de Ordem Unificado",
      officialDomains: ["oab.fgv.br"],
      queries: ["edital 47 exame de ordem"],
      role: "1ª fase",
    });
  });

  it("names no board, edition or role for a law's, product's or subject's plan", async () => {
    const { userPrompt } = await findOfficialSources({
      plan: {
        country: "BR",
        name: "Cálculo Diferencial e Integral",
        officialDomains: ["usp.br"],
        queries: ["ementa calculo 1"],
      },
      readPage,
      topic: "syllabus",
    });

    expect(readPlan(userPrompt)).toStrictEqual({
      board: null,
      country: "BR",
      edition: null,
      name: "Cálculo Diferencial e Integral",
      officialDomains: ["usp.br"],
      queries: ["ementa calculo 1"],
      role: null,
    });
  });

  it("asks for copies on other sites of the documents that couldn't be downloaded", async () => {
    const plan = {
      country: "BR",
      name: "Concurso TJ-SP",
      officialDomains: ["vunesp.com.br"],
      queries: ["edital escrevente tjsp"],
    };

    const unreadable = ["https://documento.vunesp.com.br/edital.pdf"];
    const search = await findOfficialSources({ plan, readPage, topic: "exam" });
    const copies = await findOfficialSources({ plan, readPage, topic: "exam", unreadable });

    expect(search.systemPrompt).toBe("Find the documents.\n");
    expect(search.userPrompt).not.toContain("UNREADABLE");
    expect(copies.systemPrompt).toBe("Find the documents.\nFind copies on other sites.\n");

    expect(copies.userPrompt).toContain(
      "UNREADABLE:\n- https://documento.vunesp.com.br/edital.pdf",
    );
  });

  it("keeps every part of a notice, past the limit on other documents", async () => {
    const parts = [
      boardDocument("notice", 1),
      ...[1, 2, 3, 4].map((index) => boardDocument("correction", index)),
      boardDocument("annex", 1),
      boardDocument("annex", 2),
    ];

    const pages = [1, 2, 3, 4, 5, 6, 7].map((index) => boardDocument("officialPage", index));

    vi.mocked(generateText).mockResolvedValue({
      ...createGenerateTextResult({
        board: "Board",
        documents: [...parts, ...pages],
        officialFound: true,
      }),
      sources: [{ url: "https://board.example.org/" }],
    } as never);

    const { data } = await findOfficialSources({
      plan: { country: "BR", name: "Exam", officialDomains: [], queries: ["edital"] },
      readPage,
      topic: "exam",
    });

    expect(data.documents.map((item) => item.title)).toStrictEqual([
      ...parts.map((item) => item.title),
      ...pages.slice(0, 6).map((item) => item.title),
    ]);
  });

  it("returns a file an official page links to, which no search result named", async () => {
    const archive =
      "https://doc.fipi.ru/ege/demoversii-specifikacii-kodifikatory/2027/fi_11_2027.zip";

    const page = "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory";

    readPage.mockResolvedValue({
      cut: false,
      kind: "page",
      text: `Единый государственный экзамен по физике\n\n[Скачать](${archive})`,
      url: page,
    });

    const { data } = await searchReadingPage({
      documents: [
        { ...boardDocument("syllabus", 1), title: "Физика", url: archive },
        { ...boardDocument("pastPaper", 1), url: "https://invented.example.org/fi.zip" },
      ],
      page,
    });

    expect(readPage).toHaveBeenCalledWith(page);
    expect(data.documents.map((document) => document.url)).toStrictEqual([archive]);
  });

  it("never trusts a site only because the model asked to read it", async () => {
    readPage.mockRejectedValue(new Error("Fetching failed with status 404"));

    const { data } = await searchReadingPage({
      documents: [{ ...boardDocument("notice", 1), url: "https://elsewhere.example.org/e.pdf" }],
      page: "https://elsewhere.example.org/exam",
    });

    expect(data.documents).toStrictEqual([]);
  });
});
