import { describe, expect, it } from "vitest";
import { hasOnlyCodeParts, readCodeText, writeCodeText } from "./code-text";
import { type ScreenOf } from "./draft-contract";

type Parts = Omit<ScreenOf<"code">, "id" | "link" | "type">;

const REQUEST = `curl -X POST http://localhost:3000/api/feedback \\
  -H "Content-Type: application/json" \\
  -d '{
    "course": "sandbox",
    "rating": 5
  }'`;

const PARTS: Parts = {
  blocks: [
    {
      code: "export async function GET() {\n  return Response.json({ ok: true });\n}\n\nexport const runtime = 'edge';\nexport const maxDuration = 30;",
      id: "0",
      language: "ts",
      marked: [
        { from: 2, to: 2 },
        { from: 5, to: 6 },
      ],
      name: "app/api/route.ts",
      type: "file",
    },
    {
      code: "# Setup\n\n```bash\npnpm i\n```\n\n| a | b |\n| - | - |",
      id: "1",
      language: "md",
      marked: [],
      name: "README.md",
      type: "file",
    },
    { commands: REQUEST, id: "2", output: '{ "ok": true }', type: "terminal" },
    { commands: "", id: "4", output: "Listening on :3000", type: "terminal" },
    {
      code: "User-agent: *\nAllow: /",
      id: "5",
      language: "text",
      marked: [],
      name: "robots.txt",
      type: "file",
    },
    {
      header: ["Plan", "Calls | day"],
      id: "6",
      rows: [
        { cells: ["Free", "`100`"], id: "0" },
        { cells: ["Team", ""], id: "1" },
      ],
      type: "table",
    },
    { code: "Be brief.", id: "7", language: "", marked: [], name: "", type: "file" },
  ],
  fixes: [
    { fix: "Run `vercel link` | again", id: "0", says: "`401`" },
    { fix: "Stop it", id: "1", says: "Nothing for 30 seconds" },
  ],
  text: "Send it **once**.",
  why: "The server answers what it kept.",
};

describe("a screen of code as the text it plays", () => {
  it("comes back as it was written, commands over several lines and code with a fence included", () => {
    const text = writeCodeText(PARTS, "en");

    expect(readCodeText(text)).toStrictEqual(PARTS);
    expect(hasOnlyCodeParts(text)).toBe(true);
  });

  it("marks only lines the file has, in its order, so no screen folds one away", () => {
    const file = {
      code: "1\n2\n3\n4\n5\n6\n",
      id: "0",
      language: "ts",
      marked: [
        { from: 5, to: 40 },
        { from: 3, to: 1 },
        { from: 2, to: 3 },
      ],
      name: "",
      type: "file" as const,
    };

    expect(writeCodeText({ ...PARTS, blocks: [file] }, "en")).toContain("```ts {2-3,5-6}\n1\n");
  });

  it("is nothing for words alone", () => {
    expect(readCodeText("Press **Send**, then wait.")).toBeNull();
  });

  it.each([
    ["words between two blocks", "Send it.\n\n```ts\na\n```\n\nThen:\n\n```ts\nb\n```"],
    ["a list under the code", "Send it.\n\n```ts\na\n```\n\n- One\n- Two"],
    [
      "a seventh column",
      "Send it.\n\n| a | b | c | d | e | f | g |\n| - | - | - | - | - | - | - |\n| 1 | 2 | 3 | 4 | 5 | 6 | 7 |",
    ],
  ])("has no place for %s", (_name, text) => {
    expect(hasOnlyCodeParts(text)).toBe(false);
  });
});
