import { segmentLearnerWords, segmentWords } from "@zoonk/utils/string";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { keepOtherArrangeOrders } from "./arrange-word-orders";
import {
  buildAcceptedArrangeWordSequences,
  matchesAcceptedArrangeWords,
} from "./arrange-words-answers";

const ITALIAN = "Quando pioveva l'autobus è arrivato";

describe(keepOtherArrangeOrders, () => {
  it("never splits a joined candidate word into spaced bank tiles", async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom("reading" as const, "listening" as const),
        fc.array(fc.stringMatching(/^[a-z]{2,8}$/u), { maxLength: 5, minLength: 2 }),
        (kind, words) => {
          expect(
            keepOtherArrangeOrders({
              kind,
              orders: [`${words.toReversed().join("")} today`],
              text: `today ${words.join(" ")}`,
            }),
          ).toStrictEqual([]);
        },
      ),
    );
  });

  it("keeps an order of the same tiles", () => {
    expect(
      keepOtherArrangeOrders({
        kind: "reading",
        orders: ["Quando pioveva è arrivato l'autobus"],
        text: ITALIAN,
      }),
    ).toStrictEqual(["Quando pioveva è arrivato l'autobus"]);
  });

  it("keeps the answer's own capitals and punctuation, not the tiles'", () => {
    expect(
      keepOtherArrangeOrders({
        kind: "reading",
        orders: ["Grazie, solo andata."],
        text: "Solo andata, grazie.",
      }),
    ).toStrictEqual(["Grazie, solo andata."]);
  });

  it("drops the text's own order and repeated orders", () => {
    expect(
      keepOtherArrangeOrders({
        kind: "reading",
        orders: [
          "quando pioveva l'autobus è arrivato",
          "Quando pioveva è arrivato l'autobus",
          "quando pioveva, è arrivato l'autobus",
        ],
        text: ITALIAN,
      }),
    ).toStrictEqual(["Quando pioveva è arrivato l'autobus"]);
  });

  it("keeps a translation that leaves out a tile, such as a dropped subject pronoun", () => {
    const text = "Acrescentei: «Talvez eu mude de ideia»";

    const orders = keepOtherArrangeOrders({
      kind: "listening",
      orders: ["Acrescentei: «Talvez mude de ideia»"],
      text,
    });

    const accepted = buildAcceptedArrangeWordSequences({
      kind: "listening",
      otherOrders: orders.map((order) => segmentLearnerWords(order)),
      text,
    });

    expect(
      matchesAcceptedArrangeWords(accepted, ["Acrescentei:", "«Talvez", "mude", "de", "ideia»"]),
    ).toBe(true);
  });

  it("drops an answer with no tile", () => {
    expect(
      keepOtherArrangeOrders({ kind: "reading", orders: ["", "…"], text: ITALIAN }),
    ).toStrictEqual([]);
  });

  it("drops orders with an extra or different word", () => {
    expect(
      keepOtherArrangeOrders({
        kind: "reading",
        orders: [
          "Quando pioveva è arrivato l'autobus ieri",
          "Quando pioveva è arrivato il autobus",
          "Quando piove è arrivato l'autobus",
        ],
        text: ITALIAN,
      }),
    ).toStrictEqual([]);
  });

  it("drops an order that uses a word twice in place of another", () => {
    expect(
      keepOtherArrangeOrders({
        kind: "reading",
        orders: ["Quando quando pioveva l'autobus è"],
        text: ITALIAN,
      }),
    ).toStrictEqual([]);
  });

  it("builds a listening translation from the phrase tiles its screen shows", () => {
    const [kept] = keepOtherArrangeOrders({
      kind: "listening",
      orders: [
        "毎朝私はコーヒーを飲みます",
        "毎朝 私は コーヒーを 飲みます",
        "私はコーヒーを毎朝飲む",
      ],
      text: "私は毎朝コーヒーを飲みます",
    });

    expect(kept).toBe("毎朝 私は コーヒーを 飲みます");
    expect(segmentLearnerWords(kept!)).toStrictEqual(["毎朝", "私は", "コーヒーを", "飲みます"]);
  });

  it.each([
    {
      kept: "Python を 私は 勉強しています",
      order: "Pythonを私は勉強しています",
      text: "私は Python を勉強しています",
    },
  ])("keeps joined Japanese phrases around a spaced Latin word: $text", ({ kept, order, text }) => {
    const orders = keepOtherArrangeOrders({ kind: "listening", orders: [order], text });

    expect(orders).toStrictEqual([kept]);

    expect(segmentLearnerWords(orders[0]!).toSorted()).toStrictEqual(
      segmentLearnerWords(text).toSorted(),
    );
  });

  it("builds a reading sentence from the word tiles its screen shows", () => {
    const kept = keepOtherArrangeOrders({
      kind: "reading",
      orders: ["毎朝私はコーヒーを飲みます"],
      text: "私は毎朝コーヒーを飲みます",
    });

    expect(kept).toStrictEqual(["毎朝 私 は コーヒー を 飲みます"]);

    expect(segmentWords(kept[0]!)).toStrictEqual([
      "毎朝",
      "私",
      "は",
      "コーヒー",
      "を",
      "飲みます",
    ]);
  });

  it("stores Japanese orders using the bank's tiles before grading them", () => {
    const text = "私は毎朝コーヒーを飲みます";

    const orders = keepOtherArrangeOrders({
      kind: "listening",
      orders: ["毎朝 私は コーヒー（を） 飲みます"],
      text,
    });

    const otherOrders = orders.map((order) => segmentLearnerWords(order));
    const accepted = buildAcceptedArrangeWordSequences({ kind: "listening", otherOrders, text });

    expect(otherOrders).toStrictEqual([["毎朝", "私は", "コーヒーを", "飲みます"]]);

    expect(matchesAcceptedArrangeWords(accepted, ["毎朝", "私は", "コーヒーを", "飲みます"])).toBe(
      true,
    );

    expect(
      matchesAcceptedArrangeWords(accepted, ["毎朝", "私は", "コーヒー", "を", "飲みます"]),
    ).toBe(true);

    expect(matchesAcceptedArrangeWords(accepted, ["私は", "コーヒーを", "毎朝", "飲みます"])).toBe(
      false,
    );
  });
});
