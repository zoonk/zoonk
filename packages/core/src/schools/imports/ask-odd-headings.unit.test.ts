import { matchListColumns } from "@zoonk/ai/tasks/schools/match-list-columns";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findPlace } from "../places/find-place";
import { BRAZIL, MEXICO, TURKEY, UNITED_STATES } from "./_test-utils/ugly-files";
import { askOddHeadings } from "./ask-odd-headings";
import { readList, readListText } from "./read-list";

vi.mock("@zoonk/ai/tasks/schools/match-list-columns", () => ({ matchListColumns: vi.fn() }));

vi.mock("../ai/ask-about-content", () => ({
  askAboutContent: ({ ask: send }: { ask: () => unknown }) => send(),
}));

const ask = vi.mocked(matchListColumns);

function answer(columns: object[]) {
  ask.mockResolvedValue({ data: { columns } } as never);
}

async function run(code: string, source: typeof BRAZIL | string) {
  const read = typeof source === "string" ? readListText(source) : await readList(source);

  return askOddHeadings({
    place: findPlace({ code }),
    schoolId: "a school",
    sheets: read.status === "read" ? read.sheets : [],
    userId: "someone",
  });
}

describe("a heading we don't know", () => {
  beforeEach(() => {
    ask.mockReset();
    answer([]);
  });

  it("goes to the model with the shape of its values, and comes back as a column", async () => {
    answer([{ heading: 0, nth: 1, of: "mother", what: "name" }]);

    await expect(
      run("BR", "Nome,Turma,Nome da genitora\nAna Lima,6A,Rosa Lima\nBia Reis,6B,Célia Reis"),
    ).resolves.toStrictEqual({ "Nome da genitora": { nth: 1, of: "mother", what: "name" } });

    expect(ask.mock.calls[0]?.[0]).toMatchObject({
      headings: [{ heading: "Nome da genitora", shapes: ["Aaaa Aaaa", "Aaaaa Aaaa"] }],
      known: ["Nome", "Turma"],
    });
  });

  it.each([
    ["US-OR", UNITED_STATES],
    ["BR", BRAZIL],
    ["MX", MEXICO],
    ["TR", TURKEY],
  ])("takes no name, number or phone of anyone in the list from %s", async (code, file) => {
    await run(code, file);
    const sent = JSON.stringify(ask.mock.calls);

    expect(sent).not.toMatch(
      /singh|vance|leonard|albuquerque|joana|marina|lópez|hernández|işık|çelik|\d{4}|@/iu,
    );
  });

  it("never sends a line that could be a person", async () => {
    await run("US", "Ana Lima,6A,Rosa\nPaul Reed,6B,Nadia");
    await run("US", "Name,Class,Ana Lima\nAna Lima,6A,x\nPaul Reed,6B,y");

    expect(ask).not.toHaveBeenCalled();
  });

  it("leaves the column out when the model can't be asked", async () => {
    ask.mockRejectedValue(new Error("offline"));

    await expect(run("BR", "Nome,Genitora\nAna Lima,Rosa Lima")).resolves.toStrictEqual({});
  });
});
