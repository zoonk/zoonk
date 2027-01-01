import { type CompanyLessonScreen } from "@zoonk/ai/tasks/brands/write-company-lesson";
import { describe, expect, it } from "vitest";
import { PAGE_LESSON_LIMITS } from "../lessons/page-lesson-limits";
import { GAP } from "./material-contract";
import { readMaterial } from "./read-material";
import { toWrittenDraft } from "./to-written-draft";

const SEND = `import { Marlowick } from "marlowick";

export async function send(to: string) {
  const client = new Marlowick();
  return client.invoices.send({ to });
}`;

const LONG = Array.from(
  { length: PAGE_LESSON_LIMITS.codeLines + 1 },
  (_, index) => `line(${String(index + 1)});`,
).join("\n");

const PAGE = `# Send an invoice

Install the [command line](https://marlowick.example/install) first.

\`\`\`ts title="src/send.ts"
${SEND}
\`\`\`

\`\`\`ts title="src/long.ts"
${LONG}
\`\`\``;

const material = readMaterial([
  { text: PAGE, title: "Send an invoice", url: "https://docs.example.com/send" },
]);

const write = (...screens: CompanyLessonScreen[]) =>
  toWrittenDraft({
    earlier: [],
    lesson: { button: "", leftOut: [], needs: "", screens, title: "Send an invoice" },
    material,
    pictureIds: [],
    place: { language: "en", problemId: null, productId: null, title: "" },
    website: null,
  }).screens;

function showPart(code: string, lines: string, isPart = false): CompanyLessonScreen {
  const block = material.blocks.find((each) => each.code === code);

  return {
    fixes: [],
    line: "This sends it.",
    link: null,
    name: "Send it",
    shows: [{ code: block?.number ?? 0, file: "", isPart, lines, marked: "" }],
    type: "code",
    why: "",
  };
}

const say = (url: string, name = "Install it"): CompanyLessonScreen => ({
  copies: [],
  line: "Install the command line first.",
  link: { label: "Install it", url },
  name,
  type: "words",
});

describe("a lesson written from a company's pages", () => {
  it("shows a file whole with its part marked, so what people copy runs", () => {
    expect(write(showPart(SEND, "4-5"))).toMatchObject([
      { blocks: [{ code: SEND, marked: [{ from: 4, to: 5 }], name: "src/send.ts" }] },
    ]);

    expect(write(showPart(LONG, "1,9"))).toMatchObject([
      { blocks: [{ code: `line(1);\n${GAP}\nline(9);`, marked: [] }] },
    ]);
  });

  it("says there's more of a file the page shows only some of", () => {
    expect(write(showPart(SEND, "4-5", true))).toMatchObject([
      { blocks: [{ code: `${GAP}\n${SEND}\n${GAP}`, marked: [{ from: 5, to: 6 }] }] },
    ]);
  });

  it("calls each screen by a name that fits the list of steps, or by none", () => {
    const long = "Install the command line on your computer first";

    expect(write(showPart(SEND, "4-5"), say("", long))).toStrictEqual([
      expect.objectContaining({ name: "Send it" }),
      expect.not.objectContaining({ name: long }),
    ]);
  });

  it("leads where the page's own links do, and nowhere it never says", () => {
    expect(
      write(say("https://marlowick.example/install"), say("https://elsewhere.example")),
    ).toMatchObject([
      { link: { label: "Install it", url: "marlowick.example/install" } },
      { link: null },
    ]);
  });
});
