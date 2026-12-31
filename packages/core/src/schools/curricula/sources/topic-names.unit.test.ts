import { TOPIC_PICTURES } from "@zoonk/ai/tasks/schools/topic-pictures";
import { describe, expect, it } from "vitest";
import { type CurriculumItem } from "../curriculum";
import bncc from "../generated/bncc.json" with { type: "json" };
import { readSaeb } from "./saeb";
import { addTopicNames, toTopicKey, topicNamesSchema } from "./topic-names";
import file from "./us-topic-names.json" with { type: "json" };

const names = topicNamesSchema.parse(file);

const TOPIC: CurriculumItem = {
  code: "6.RP.A.1",
  grades: ["6"],
  id: "ratios",
  kind: "Standard",
  order: 0,
  otherCodes: [],
  parent: null,
  replacedBy: null,
  shortTitle: null,
  subjects: ["math"],
  teachable: true,
  text: "Understand  ratios, and use them.",
};

const framework = { textUse: "show" } as never;

describe("the short names and pictures of official topics", () => {
  it("follow the words from state to state, whatever their capitals and commas", () => {
    const given = {
      [toTopicKey({ subjects: ["math"], text: "understand ratios and use them" })]: [
        "Ratios",
        "paint bucket",
      ] as [string, string],
    };

    const heading = { ...TOPIC, teachable: false };
    const elsewhere = { ...TOPIC, subjects: ["science"] };
    const { items } = addTopicNames({ framework, items: [TOPIC, heading, elsewhere] }, given);

    expect(items).toStrictEqual([
      { ...TOPIC, picture: "paint bucket", shortTitle: "Ratios" },
      heading,
      elsewhere,
    ]);
  });

  it("all wear a picture from the list for a classroom's wall", () => {
    const pictures = [
      ...Object.values(names).map(([, picture]) => picture),
      ...bncc.flatMap(({ items }) =>
        items.flatMap((item) => ("picture" in item ? (item.picture ?? []) : [])),
      ),
      ...readSaeb().items.flatMap(({ picture }) => picture ?? []),
    ];

    expect([...new Set(pictures)].filter((name) => !TOPIC_PICTURES.has(name))).toStrictEqual([]);
  });

  it("are a name and never a sentence, a code or what a student will do", () => {
    const wrong = Object.values(names)
      .flatMap(([name]) => name ?? [])
      .filter(
        (name) =>
          name.length > 50 ||
          /^(?:students?|understand|demonstrate)\s|(?<!\.\w)\.$|[A-Z]\.\d/iu.test(name),
      );

    expect(wrong).toStrictEqual([]);
  });
});
