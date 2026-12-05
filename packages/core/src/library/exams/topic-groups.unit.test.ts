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
    ).toStrictEqual([
      { name: "Física", topics: ["1 Energia", "2 Calor"] },
      { name: "Química", topics: ["Transformações químicas"] },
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
    ).toStrictEqual([]);
  });
});
