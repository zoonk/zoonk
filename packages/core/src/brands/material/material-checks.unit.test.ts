import { describe, expect, it } from "vitest";
import { type CodeBlock, type DraftScreen } from "../lesson-drafts/draft-contract";
import { findMadeUp } from "./check-made-up";
import { findMissing } from "./check-missing";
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

const madeUpIn = (screen: DraftScreen) =>
  findMadeUp({ material, screens: [screen] }).map(({ text }) => text);

describe("a lesson of code held against its page", () => {
  it("passes what the page says, whole or in part", () => {
    const part = `const client = new Marlowick();\n⋯\nconsole.log(invoice.status);`;
    const screens = [screenOf([file(part)]), screenOf([file(WHOLE), run("sent")])];

    expect(findMadeUp({ material, screens })).toStrictEqual([]);

    const { leftOut, missing } = findMissing({ material, screens });

    expect(missing).toStrictEqual([]);
    expect(leftOut.map(({ reason }) => reason)).toStrictEqual(["versionControl"]);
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

  it("asks for the file as the page leaves it and the command that runs it", () => {
    const { leftOut, missing } = findMissing({ material, screens: [screenOf([file(FIRST)])] });

    expect(missing.map(({ code }) => code)).toStrictEqual([WHOLE, "npx tsx src/send.ts"]);
    expect(leftOut).toHaveLength(1);
  });
});
