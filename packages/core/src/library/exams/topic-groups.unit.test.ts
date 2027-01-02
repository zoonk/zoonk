import { describe, expect, it } from "vitest";
import { groupTopicsByHeading } from "./topic-groups";

const kept = (text: string) => ({ kept: true, text });

describe(groupTopicsByHeading, () => {
  it("puts each topic under the heading before it, leaving the ones above the first heading out", () => {
    expect(
      groupTopicsByHeading({
        headings: [
          { firstTopic: "1 Energia", name: "Física" },
          { firstTopic: "Transformações químicas", name: " Química " },
        ],
        topics: [
          kept("Introdução"),
          kept("1 Energia"),
          kept("2 Calor"),
          { kept: false, text: "Não confirmado" },
          kept("Transformações químicas"),
        ],
      }),
    ).toStrictEqual({
      groups: [
        { name: "Física", topics: ["1 Energia", "2 Calor"] },
        { name: "Química", topics: ["Transformações químicas"] },
      ],
      topics: ["Introdução", "1 Energia", "2 Calor", "Transformações químicas"],
    });
  });

  it("names an item two headings list after each one, so neither topic is lost", () => {
    expect(
      groupTopicsByHeading({
        headings: [
          { firstTopic: "Objetivo", name: "Estoques" },
          { firstTopic: "Objetivo", name: "Ativo imobilizado" },
        ],
        topics: [kept("Objetivo"), kept("Mensuração"), kept("Objetivo"), kept("Depreciação")],
      }),
    ).toStrictEqual({
      groups: [
        { name: "Estoques", topics: ["Estoques: Objetivo", "Mensuração"] },
        { name: "Ativo imobilizado", topics: ["Ativo imobilizado: Objetivo", "Depreciação"] },
      ],
      topics: ["Estoques: Objetivo", "Mensuração", "Ativo imobilizado: Objetivo", "Depreciação"],
    });
  });

  it("names a sentence two items of one heading repeat after each item, so neither topic is lost", () => {
    expect(
      groupTopicsByHeading({
        headings: [],
        topics: [
          kept("2. Crime"),
          kept("Conceito"),
          kept("Tipicidade"),
          kept("3. Sociedades limitadas (Lei nº 10.406)"),
          kept("Conceito"),
        ],
      }).topics,
    ).toStrictEqual([
      "2. Crime",
      "Crime: Conceito",
      "Tipicidade",
      "3. Sociedades limitadas (Lei nº 10.406)",
      "Sociedades limitadas: Conceito",
    ]);
  });

  it("drops headings out of order or whose topics are gone, and groups nothing with one left", () => {
    expect(
      groupTopicsByHeading({
        headings: [
          { firstTopic: "B", name: "Second" },
          { firstTopic: "A", name: "First, listed late" },
          { firstTopic: "C", name: "Gone" },
          { firstTopic: "Missing", name: "Nowhere" },
        ],
        topics: [kept("A"), kept("B"), { kept: false, text: "C" }],
      }),
    ).toStrictEqual({ groups: [], topics: ["A", "B"] });
  });
});
