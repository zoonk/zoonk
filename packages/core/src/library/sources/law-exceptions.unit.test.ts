import { describe, expect, it } from "vitest";
import { listExceptionArticles } from "./law-exceptions";

describe(listExceptionArticles, () => {
  it.each([
    [
      "Quando do ingresso, o servidor será enquadrado no padrão inicial previsto para a classe respectiva, ressalvado o disposto no artigo 39 desta lei complementar.",
      ["39"],
    ],
    ["Será enquadrado no padrão inicial, ressalvado o disposto\nno artigo 39 desta lei.", ["39"]],
    ["À exceção do artigo 39, aplica-se a regra geral.", ["39"]],
    ["Except as provided in §§ 107.39(a) and (b) and 107.145, no one may.", ["107.39", "107.145"]],
    ["Salvo o disposto no § 2º do art. 29, a sessão será suspensa.", ["29"]],
    ["Except as provided in § 107.39 of this part, no person may operate.", ["107.39"]],
    [
      "Corresponde al Consejo, sin perjuicio de lo establecido en los artículos 10 y 11, fijar la plantilla.",
      ["10", "11"],
    ],
    // Another law's article, and a citation that makes no exception.
    ["Ressalvado o disposto no § 1º do art. 42 da Constituição da República, cabe demissão.", []],
    ["O prazo de que trata o artigo 14 conta-se em dias úteis.", []],
  ])("finds the exceptions named in %j", (text, articles) => {
    expect(listExceptionArticles(text)).toStrictEqual(articles);
  });
});
