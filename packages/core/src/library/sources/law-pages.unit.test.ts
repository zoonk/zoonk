import { describe, expect, it } from "vitest";
import { selectLawArticles, toLawPages } from "./law-pages";

const LONG = "regra de contagem de prazos ".repeat(20).trim();

function lawOf(articles: readonly string[]) {
  return toLawPages({
    index: 0,
    source: {
      contentHash: "hash",
      id: "law",
      mimeType: "text/html",
      text: articles.join("\n"),
      title: "Lei",
    },
  });
}

function select({
  maxCharacters,
  pages,
  picked,
}: {
  maxCharacters?: number;
  pages: ReturnType<typeof lawOf>;
  picked: string[];
}) {
  return selectLawArticles({
    laws: [{ pages, picked, terms: [] }],
    maxCharacters,
    query: "prazos",
  })[0];
}

describe(selectLawArticles, () => {
  it("leaves out a rule whose exception doesn't fit, since its law takes it back there", () => {
    const pages = lawOf([
      `Art. 1º ${LONG}.`,
      `Art. 2º ${LONG}, ressalvado o disposto no art. 3º.`,
      `Art. 3º ${LONG} ${LONG}.`,
      "Art. 4º Prazo de dez dias.",
    ]);

    const picked = ["Art. 1º", "Art. 2º", "Art. 4º"];

    expect(select({ pages, picked })).toStrictEqual(["Art. 1º", "Art. 2º", "Art. 3º", "Art. 4º"]);

    expect(select({ maxCharacters: 2200, pages, picked })).toStrictEqual(["Art. 1º", "Art. 4º"]);
  });

  it("reads a law too short to have articles of its own pages, whatever was picked", () => {
    const pages = lawOf(["Art. 1º Os prazos contam-se em dias úteis.", "Art. 2º Vigência hoje."]);

    expect(select({ pages, picked: ["Art. 1º"] })).toHaveLength(1);
  });
});
