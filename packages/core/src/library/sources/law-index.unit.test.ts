import { describe, expect, it } from "vitest";
import { buildLawIndex } from "./law-index";

describe(buildLawIndex, () => {
  it("lists each article's wording in force once under its chapter, apart from the act that approves the law", () => {
    const index = buildLawIndex(
      [
        "Art. 1º Fica aprovado o Regimento.",
        "Art. 2º Esta Resolução entra em vigor hoje.",
        "CAPÍTULO I",
        "DOS DEPUTADOS",
        "Art. 1º O Deputado toma posse perante a Mesa.",
        "Art. 2º (Revogado)",
        "Art. 2º O Deputado licencia-se por motivo de saúde.",
      ].join("\n"),
    );

    expect(index).toStrictEqual({
      labels: ["Art. 1º", "Art. 2º", "Text 2, Art. 1º", "Text 2, Art. 2º"],
      text: [
        "1. Art. 1º: Fica aprovado o Regimento.",
        "2. Art. 2º: Esta Resolução entra em vigor hoje.",
        "# CAPÍTULO I DOS DEPUTADOS",
        "3. Text 2, Art. 1º: O Deputado toma posse perante a Mesa.",
        "4. Text 2, Art. 2º: O Deputado licencia-se por motivo de saúde.",
      ].join("\n"),
    });
  });

  it("has no index for a text not written in articles", () => {
    expect(buildLawIndex("1. The accountant keeps client information secret.")).toBeNull();
  });
});
