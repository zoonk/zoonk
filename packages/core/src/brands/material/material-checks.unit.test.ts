import { describe, expect, it } from "vitest";
import { type CodeBlock, type DraftScreen } from "../lesson-drafts/draft-contract";
import { findMadeUp, toSaid } from "./check-made-up";
import { listLeftOut } from "./check-missing";
import { readMaterial } from "./read-material";

const FIRST = `import { Marlowick } from "marlowick";

const client = new Marlowick();`;

const WHOLE = `import { Marlowick } from "marlowick";

const client = new Marlowick();
const invoice = await client.invoices.send({ to: "ana@example.com" });
console.log(invoice.status);`;

const PAGE = `# Send an invoice

Create \`src/send.ts\`:

\`\`\`ts
${FIRST}
\`\`\`

1. Add the call:

   \`\`\`ts title="src/send.ts"
${WHOLE.replaceAll(/^/gmu, "   ")}
   \`\`\`

## Try it

\`\`\`bash
$ npx tsx src/send.ts
sent
\`\`\`

A key that expired prints \`401\`. Make another one in **API keys**.

| Plan | Invoices a day |
| --- | --- |
| Free | 10 |
| Team | 500 |

## Commit

\`\`\`bash
git add . && git commit -m "Send an invoice"
\`\`\``;

const material = readMaterial([{ text: PAGE, title: "Send an invoice", url: null }]);

const file = (code: string): CodeBlock => ({
  code,
  id: "0",
  language: "ts",
  marked: [],
  name: "src/send.ts",
  type: "file",
});

const run = (output: string): CodeBlock => ({
  commands: "npx tsx src/send.ts",
  id: "1",
  output,
  type: "terminal",
});

function screenOf(blocks: CodeBlock[], text = "Run it."): DraftScreen {
  return {
    blocks,
    fixes: [{ fix: "Make another one in **API keys**", id: "0", says: "`401`" }],
    id: crypto.randomUUID(),
    link: null,
    text,
    type: "code",
    why: "",
  };
}

const table = (cells: string[]): CodeBlock => ({
  header: ["Plan", "Invoices a day"],
  id: "2",
  rows: [{ cells, id: "0" }],
  type: "table",
});

const guess = (reveal: string): DraftScreen => ({
  id: crypto.randomUUID(),
  options: [
    { id: "0", isCorrect: false, text: "`undefined`" },
    { id: "1", isCorrect: true, text: "`401`" },
  ],
  question: "Your key is `mw_old`, and it expired. What prints?",
  reveal,
  type: "try",
});

const listUnsaid = (...blocks: CodeBlock[]) =>
  listLeftOut({ material, screens: blocks.map((block) => screenOf([block])) })
    .filter(({ reason }) => reason === "unsaid")
    .map(({ block }) => material.blocks.find(({ number }) => number === block)?.code);

const madeUpIn = (screen: DraftScreen) =>
  findMadeUp({ material, screens: [screen] }).map(({ text }) => text);

describe("what a page fences as a shell's", () => {
  it.each([
    ["commands", "# Once\nnpm i\nMODE=test npm run send"],
    ["file", "# .env.local\nMARLOWICK_KEY=mw_123"],
    ["output", "# You see this:\nError: no key\n[DEBUG] call 1"],
  ])("is %s when that's what it holds", (kind, code) => {
    const { blocks } = readMaterial([
      { text: `\`\`\`bash\n${code}\n\`\`\``, title: "", url: null },
    ]);

    expect(blocks.map((block) => block.kind)).toStrictEqual([kind]);
  });
});

const fence = (code: string) => `\`\`\`\n${code}\n\`\`\``;

describe("what goes in the fields of a form", () => {
  it("stays in the page's words, for each to be copied by itself", () => {
    const fields = "Email: ana@example.com\nMessage: Does this work?";
    const text = `Fill it in:\n\n${fence(fields)}\n\nThen ask:\n\n${fence("Show me: what came in")}`;
    const { blocks, pages } = readMaterial([{ text, title: "", url: null }]);

    expect(blocks.map(({ code }) => code)).toStrictEqual(["Show me: what came in"]);
    expect(pages[0]?.pieces[0]).toMatchObject({ words: expect.stringContaining(fields) });
  });
});

describe("a lesson of code held against its page", () => {
  it("passes what the page says, whole or in part", () => {
    const part = `const client = new Marlowick();\n⋯\nconsole.log(invoice.status);`;
    const screens = [screenOf([file(part)]), screenOf([file(WHOLE), run("sent")])];

    expect(findMadeUp({ material, screens })).toStrictEqual([]);

    expect(listLeftOut({ material, screens }).map(({ reason }) => reason)).toStrictEqual([
      "versionControl",
    ]);
  });

  it("passes a table of the page's, whole or some of its rows, and finds a changed cell", () => {
    expect(madeUpIn(screenOf([table(["Team", "500"])]))).toStrictEqual([]);
    expect(madeUpIn(screenOf([table(["Team", "5000"])]))).toHaveLength(1);
  });

  it("finds a changed line, a join nobody marked, an output and a name the page never says", () => {
    const joined = `const client = new Marlowick();\nconsole.log(invoice.status);`;

    expect(madeUpIn(screenOf([file(WHOLE.replace("ana@", "bob@"))]))).toHaveLength(1);
    expect(madeUpIn(screenOf([file(joined)]))).toStrictEqual([joined]);
    expect(madeUpIn(screenOf([run("sent to Ana")]))).toHaveLength(1);

    expect(madeUpIn(screenOf([], "Set `MARLOWICK_KEY` in **Settings**"))).toStrictEqual([
      "MARLOWICK_KEY",
      "Settings",
    ]);
  });

  it("takes code a sentence names by how it starts and ends, and none that starts another way", () => {
    expect(madeUpIn(screenOf([], "Delete `const client = ... Marlowick();`."))).toStrictEqual([]);

    expect(madeUpIn(screenOf([], "Delete `let client = ... Marlowick();`."))).toStrictEqual([
      "let client = ... Marlowick();",
    ]);
  });

  it("takes a file's path from a folder the page names apart, and from no other", () => {
    const page = "Work in `starter/`. Then open `backend/main.py`.";
    const folders = readMaterial([{ text: page, title: "", url: null }]);

    const say = (path: string) =>
      findMadeUp({
        material: folders,
        screens: [
          { id: crypto.randomUUID(), link: null, text: `Open \`${path}\`.`, type: "words" },
        ],
      });

    expect(say("starter/backend/main.py")).toStrictEqual([]);
    expect(say("finished/backend/main.py")).toHaveLength(1);
  });

  it("lets a guess suppose something, and explains it only with what the page says", () => {
    expect(madeUpIn(guess("An expired key prints `401`."))).toStrictEqual([]);
    expect(madeUpIn(guess("An expired key prints `403`."))).toStrictEqual(["403"]);
  });

  it("names the file as the page leaves it and the command that runs it, until both are there", () => {
    expect(listUnsaid(file(FIRST))).toStrictEqual([WHOLE, "npx tsx src/send.ts"]);

    // The rest of the file on a screen of its own is as good as all of it on one.
    const rest = WHOLE.split("\n").slice(3).join("\n");

    expect(listUnsaid(file(FIRST), file(rest), run("sent"))).toStrictEqual([]);
  });

  it("reads a page with more code in its words than a call can hold", () => {
    const text = "Press `Send`. ".repeat(20_000);
    const words = readMaterial([{ text, title: "", url: null }]);

    expect(toSaid(words).code).toStrictEqual(new Set(["Send"]));
  });
});
