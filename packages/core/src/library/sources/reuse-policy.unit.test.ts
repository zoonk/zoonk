import { describe, expect, it } from "vitest";
import { getKnownReusePolicy, isRefusedPublisher } from "./reuse-policy";

describe(getKnownReusePolicy, () => {
  it("matches a board's subdomain and its name with accents", () => {
    expect(
      getKnownReusePolicy({ url: "https://conhecimento.fgv.br/concursos/oab" }),
    ).not.toBeNull();

    expect(getKnownReusePolicy({ publisher: "Fundação Getúlio Vargas" })?.pastQuestions).toBe(
      "allowedWithCitation",
    );
  });

  it("returns null for unknown boards so items stay original", () => {
    const policy = getKnownReusePolicy({
      publisher: "Kultusministerium Baden-Württemberg",
      url: "https://km-bw.de/abitur",
    });

    expect(policy).toBeNull();
  });

  it("doesn't match a board's short name inside another word", () => {
    expect(getKnownReusePolicy({ publisher: "Instituto AFCCX" })).toBeNull();
    expect(getKnownReusePolicy({ url: "https://notfgv.br.example.com" })).toBeNull();
  });
});

describe(isRefusedPublisher, () => {
  it("refuses a textbook publisher by its site or its name, and never a public body", () => {
    expect(isRefusedPublisher({ url: "https://conteudo.ftd.com.br/matematica" })).toBe(true);
    expect(isRefusedPublisher({ publisher: "Editora Moderna Ltda." })).toBe(true);
    expect(isRefusedPublisher({ url: "https://www.gov.br/mec/guia.pdf" })).toBe(false);
  });
});
