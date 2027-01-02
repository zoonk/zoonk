import { describe, expect, it } from "vitest";
import { listCovered } from "./list-covered";

describe(listCovered, () => {
  it("names the notice's top items, and keeps every one that no listed item holds", () => {
    expect(
      listCovered({
        topics: [
          "Ética",
          "1.1 Princípios",
          "2 Português",
          "2.1 Crase",
          "4.1 Coesão textual",
          "a) NBC TG 16 (disponível em: https://example.com/16), exceto os itens 10 a 20",
          "Estoques: objetivo, alcance, definições, mensuração, reconhecimento no resultado e divulgação",
          "Lei nº 8.112/1990",
        ],
      }),
    ).toStrictEqual([
      "Ética",
      "Português",
      "Coesão textual",
      "NBC TG 16, exceto os itens 10 a 20",
      "Estoques",
      "Lei nº 8.112/1990",
    ]);
  });

  it("keeps a heading's topics when the line above them belongs to the heading before", () => {
    expect(
      listCovered({
        topics: ["1 Ética", "1.1 Princípios", "Códigos de conduta", "2.1 Crase", "2.2 Gramática"],
      }),
    ).toStrictEqual(["Ética", "Códigos de conduta", "Crase", "Gramática"]);
  });
});
