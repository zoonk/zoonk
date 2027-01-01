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
      code: "export async function GET() {\n  return Response.json({ ok: true });\n}",
      id: "0",
      language: "ts",
      marked: [
        { from: 2, to: 2 },
        { from: 4, to: 6 },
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
