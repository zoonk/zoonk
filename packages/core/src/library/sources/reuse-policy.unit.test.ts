import { describe, expect, it } from "vitest";
import { getKnownReusePolicy } from "./reuse-policy";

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
