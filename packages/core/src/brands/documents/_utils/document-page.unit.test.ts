import { describe, expect, it } from "vitest";
import { toTextPage } from "./document-page";

const WORDS = "Count the links on the old chain, then set the new one beside it. ".repeat(3);

function read(text: string) {
  return toTextPage({
    mimeType: "text/markdown",
    name: "fit-a-chain.md",
    text,
    url: "https://halden.example/fit-a-chain",
  });
}

describe(toTextPage, () => {
  it("names a page by its title field, else its heading, else its file", () => {
    expect(
      [`---\ntitle: "Fit a chain"\nnav: 1\n---\n${WORDS}`, `# Chains\n${WORDS}`, WORDS].map(
        (text) => read(text)?.title,
      ),
    ).toStrictEqual(["Fit a chain", "Chains", "fit-a-chain.md"]);
  });

  it("leaves the fields out of the text, so a new date alone changes nothing", () => {
    const [first, second] = ["2026-01-01", "2026-02-01"].map((date) =>
      read(`---\nupdated: ${date}\n---\n${WORDS}`),
    );

    expect(first?.contentHash).toBe(second?.contentHash);
  });

  it("leaves out a page with almost nothing on it", () => {
    expect(read("# Coming soon")).toBeNull();
  });
});
