import { describe, expect, it } from "vitest";
import { listCopiedParts } from "./copied-parts";

const code = [
  'import { connection } from "next/server";',
  "",
  "export default async function Home() {",
  "  const items = await getItems();",
  '  const open = "{";',
  "  return items;",
  "}",
].join("\n");

const copies = (...marked: { from: number; to: number }[]) =>
  listCopiedParts({ code, language: "ts", marked }).map(({ from }) => from);

describe(listCopiedParts, () => {
  it("offers lines that stand by themselves, and never half a function", () => {
    expect(copies({ from: 1, to: 1 }, { from: 3, to: 4 }, { from: 4, to: 5 })).toStrictEqual([
      1, 4,
    ]);

    expect(copies({ from: 3, to: 7 })).toStrictEqual([3]);
  });

  it("leaves a file that's all marked to its own button", () => {
    expect(copies({ from: 1, to: 7 })).toStrictEqual([]);
  });
});
