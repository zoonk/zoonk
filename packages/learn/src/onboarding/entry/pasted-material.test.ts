import { describe, expect, it } from "vitest";
import {
  getPastedTitle,
  toPastedMaterial,
  withLinksCapped,
  withoutPasted,
} from "./pasted-material";

const SHORT = { selectionLength: 0, wordsLength: 0 };

describe(toPastedMaterial, () => {
  it("keeps a short paste in the words", () => {
    expect(toPastedMaterial({ ...SHORT, pasted: "pass my bio exam" })).toStrictEqual({
      kind: "inline",
    });
  });

  it("attaches a paste of 1,000 characters or more as text, whole", () => {
    const pasted = `  ${"a".repeat(1000)}\n`;

    expect(toPastedMaterial({ ...SHORT, pasted })).toStrictEqual({
      kind: "text",
      text: "a".repeat(1000),
    });
  });

  it("attaches a short paste that would take the words past their limit", () => {
    expect(
      toPastedMaterial({ pasted: "a".repeat(200), selectionLength: 0, wordsLength: 1900 }),
    ).toStrictEqual({ kind: "text", text: "a".repeat(200) });
  });

  it("counts the words a paste replaces as gone", () => {
    expect(
      toPastedMaterial({ pasted: "a".repeat(200), selectionLength: 300, wordsLength: 1900 }),
    ).toStrictEqual({ kind: "inline" });
  });

  it("attaches a lone web link as a link, with its query and fragment", () => {
    const url = "https://openstax.org/books/biology-2e/pages/1?x=1#top";

    expect(toPastedMaterial({ ...SHORT, pasted: ` ${url}\n` })).toStrictEqual({
      kind: "link",
      url,
    });
  });

  it("keeps a link inside a sentence, and other kinds of address, in the words", () => {
    expect(toPastedMaterial({ ...SHORT, pasted: "read https://openstax.org first" })).toStrictEqual(
      { kind: "inline" },
    );

    expect(toPastedMaterial({ ...SHORT, pasted: "mailto:teacher@school.org" })).toStrictEqual({
      kind: "inline",
    });
  });

  it("keeps a blank paste in the words", () => {
    expect(
      toPastedMaterial({ pasted: "   ", selectionLength: 0, wordsLength: 1999 }),
    ).toStrictEqual({ kind: "inline" });
  });
});

describe(withLinksCapped, () => {
  const link = { kind: "link", url: "https://openstax.org/books/biology-2e" } as const;

  it("keeps a lone link in the words at the upload limit while they can take it", () => {
    expect(withLinksCapped({ pasted: link, selectionLength: 0, wordsLength: 10 })).toStrictEqual({
      kind: "inline",
    });
  });

  it("keeps a lone link whole as text when the words can't take it", () => {
    expect(withLinksCapped({ pasted: link, selectionLength: 0, wordsLength: 1990 })).toStrictEqual({
      kind: "text",
      text: link.url,
    });
  });
});

describe(getPastedTitle, () => {
  it("names a paste by its first line with words", () => {
    expect(getPastedTitle("\n\n  BIO 110 syllabus  \nWeek 1")).toBe("BIO 110 syllabus");
  });

  it("cuts a long first line at a word", () => {
    const title = getPastedTitle(`${"word ".repeat(40)}\nWeek 1`);

    expect(title.length).toBeLessThanOrEqual(121);
    expect(title).toMatch(/word…$/u);
  });
});

describe(withoutPasted, () => {
  it("takes the paste out of the words typed around it", () => {
    expect(
      withoutPasted({ pasted: "Reefs grow slowly.", words: "Coral reefs Reefs grow slowly." }),
    ).toBe("Coral reefs ");
  });

  it("finds a paste whose line breaks the box changed", () => {
    expect(
      withoutPasted({
        pasted: "Week 1\r\nWeek 2\rWeek 3",
        words: "Biology Week 1\nWeek 2\nWeek 3",
      }),
    ).toBe("Biology ");
  });

  it("is null once the paste isn't in the words whole", () => {
    expect(withoutPasted({ pasted: "Reefs grow slowly.", words: "Reefs grow fast." })).toBeNull();
  });
});
