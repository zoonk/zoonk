import { logWarning } from "@zoonk/utils/logger";
import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { type PlanScopeContext } from "../lessons/lesson-question-context";
import { type GoalTutorSearchResult, createSearchWebTool } from "./goal-tutor-web-search";
import type * as Ai from "ai";

vi.mock("./goal-tutor-web-search.prompt.md", () => ({ default: "Search these queries." }));

vi.mock("./goal-tutor-search-words", () => ({
  findPersonalWords: vi.fn(async () => new Set(["Sofia", "BNDES", "1990"])),
}));

vi.mock("@zoonk/utils/logger", () => ({ logWarning: vi.fn() }));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const PLAN = {
  challenges: [],
  course: null,
  exam: null,
  goal: {
    cutoff: null,
    kind: "exam",
    target: null,
    targetDate: "2027-01-10",
    title: "OAB da Sofia",
  },
  language: "pt",
  mistakes: [],
  scope: { kind: "plan" },
  setup: null,
  stage: null,
  today: null,
  version: 1,
} satisfies PlanScopeContext;

const SEARCHED = { objective: "Fontes atuais.", search_queries: ["ADI 1194 STF cláusula"] };

const STF_SOURCE = {
  excerpts: ["O STF julgou a ADI 1194.", "Tese fixada."],
  publish_date: "2026-09-01",
  title: "ADI 1194",
  url: "https://portal.stf.jus.br/adi-1194",
};

const FOUND = { results: [STF_SOURCE], search_id: "search-1" };

function searchResult(output: unknown = FOUND) {
  const result = createGenerateTextResult(null, "openai/gpt-6-luna");

  const step = {
    ...result.finalStep,
    staticToolCalls: [{ input: SEARCHED, toolName: "searchWeb" }],
    staticToolResults: [{ output, toolName: "searchWeb" }],
  };

  return { ...result, steps: [step] } as typeof result;
}

function searchTool() {
  return createSearchWebTool({
    contextSnapshot: PLAN,
    earlierMessages: [],
    learnerMemory: ["Trabalha no BNDES"],
    message: "Sou a Sofia, nascida em 1990, sofia@gmail.com",
  });
}

function callSearch({
  abortSignal,
  queries,
  tool,
}: {
  abortSignal?: AbortSignal;
  queries: string[];
  tool: ReturnType<typeof searchTool>;
}) {
  return Promise.resolve(
    tool.execute?.({ queries }, { abortSignal, context: {}, messages: [], toolCallId: "1" }),
  ) as Promise<GoalTutorSearchResult>;
}

function search(queries: string[], abortSignal?: AbortSignal) {
  return callSearch({ abortSignal, queries, tool: searchTool() });
}

describe(createSearchWebTool, () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends the search only the query built in code, and what it found to the buddy", async () => {
    vi.mocked(generateText).mockResolvedValueOnce(searchResult());

    await expect(
      search(["ADI 1194 STF cláusula Sofia sofia@gmail.com BNDES 1990", "Sofia"]),
    ).resolves.toStrictEqual({
      results: [
        {
          excerpt: "O STF julgou a ADI 1194.\n\nTese fixada.",
          publishDate: "2026-09-01",
          title: "ADI 1194",
          url: "https://portal.stf.jus.br/adi-1194",
        },
      ],
      searched: [SEARCHED],
      status: "found",
    });

    const options = vi.mocked(generateText).mock.lastCall?.[0];

    expect(options?.prompt).toBe(SEARCHED.search_queries[0]);
    expect(options?.toolChoice).toStrictEqual({ toolName: "searchWeb", type: "tool" });
  });

  it("gives the buddy at most ten sources of up to 1,500 characters each, once each", async () => {
    const sources = Array.from({ length: 12 }, (_, index) => ({
      excerpts: ["a".repeat(2000)],
      publish_date: null,
      title: "Fonte",
      url: `https://example.com/${index}`,
    }));

    vi.mocked(generateText).mockResolvedValueOnce(
      searchResult({ results: [STF_SOURCE, STF_SOURCE, ...sources], search_id: "search-1" }),
    );

    const result = await search(["ADI 1194 STF"]);
    const results = result.status === "found" ? result.results : [];

    expect(results.map(({ url }) => url)).toStrictEqual([
      STF_SOURCE.url,
      "https://example.com/0",
      "https://example.com/1",
      "https://example.com/2",
      "https://example.com/3",
      "https://example.com/4",
      "https://example.com/5",
      "https://example.com/6",
      "https://example.com/7",
      "https://example.com/8",
    ]);

    expect(results.at(-1)?.excerpt).toHaveLength(1500);
  });

  it("searches nothing when nothing but the learner's data was proposed", async () => {
    await expect(search(["Sofia BNDES sofia@gmail.com"])).resolves.toStrictEqual({
      status: "nothingToSearch",
    });

    expect(generateText).not.toHaveBeenCalled();
  });

  it("searches once per message, even when the model calls it twice in one step", async () => {
    vi.mocked(generateText).mockResolvedValueOnce(searchResult());
    const tool = searchTool();

    const [first, second] = await Promise.all([
      callSearch({ queries: ["ADI 1194 STF"], tool }),
      callSearch({ queries: ["Súmula 331 TST"], tool }),
    ]);

    expect(generateText).toHaveBeenCalledOnce();
    expect(second).toStrictEqual(first);
  });

  it("answers without the search when it fails, logging only the failure's kind", async () => {
    vi.mocked(generateText).mockRejectedValueOnce(
      new Error("Gateway unavailable for query ADI 1194 STF"),
    );

    await expect(search(["ADI 1194 STF"])).resolves.toStrictEqual({ status: "unavailable" });
    expect(logWarning).toHaveBeenCalledWith("[Goal Tutor Web Search Error]", { name: "Error" });
    expect(JSON.stringify(vi.mocked(logWarning).mock.calls)).not.toContain("ADI");

    vi.mocked(generateText).mockResolvedValueOnce(
      searchResult({ error: "rate_limit", message: "Too many requests" }),
    );

    await expect(search(["ADI 1194 STF"])).resolves.toStrictEqual({ status: "unavailable" });
  });

  it("answers without the search when it returns no sources", async () => {
    vi.mocked(generateText).mockResolvedValueOnce(
      searchResult({ results: [], search_id: "search-1" }),
    );

    await expect(search(["ADI 1194 STF"])).resolves.toStrictEqual({ status: "unavailable" });
  });

  it("answers without the search when it runs past its deadline", async () => {
    const deadline = new AbortController();

    vi.mocked(generateText).mockImplementationOnce(
      ({ abortSignal }) =>
        new Promise((_, reject) => {
          abortSignal?.addEventListener(
            "abort",
            () => reject(new Error("The search was aborted", { cause: abortSignal.reason })),
            { once: true },
          );
        }),
    );

    const searching = search(["ADI 1194 STF"], deadline.signal);
    await vi.waitFor(() => expect(generateText).toHaveBeenCalledOnce());
    deadline.abort(new DOMException("The operation timed out.", "TimeoutError"));

    await expect(searching).resolves.toStrictEqual({ status: "unavailable" });
    expect(vi.mocked(generateText).mock.lastCall?.[0].abortSignal).toBe(deadline.signal);
  });
});
