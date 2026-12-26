import { describe, expect, it } from "vitest";
import { type FoundPoint, type KnownPoint, reconcilePoints, toPointKey } from "./reconcile-points";

const PAGE = { page: 1, sourceId: "policy", textHash: "new" };

function found(words: string, attrs: Partial<FoundPoint> = {}): FoundPoint {
  return { ...PAGE, isAboutNeed: true, words, ...attrs };
}

function known(words: string, attrs: Partial<KnownPoint> = {}): KnownPoint {
  return {
    earlierWords: null,
    id: words,
    key: toPointKey({ sourceId: "policy", words }),
    sourceId: "policy",
    state: "taught",
    words,
    ...attrs,
  };
}

const CREDIT = "Store credit is offered from day 31 to day 90.";
const LONGER = "Store credit is offered from day 31 to day 180.";
const GIFTS = "Gifts can be changed without the card.";

describe(reconcilePoints, () => {
  it("keeps what's said the same, whatever moved around it", () => {
    expect(
      reconcilePoints({
        found: [found("Store credit is offered\nfrom day 31 to day 90.", { page: 3 })],
        known: [known(CREDIT)],
      }),
    ).toStrictEqual({
      added: [],
      gone: [],
      kept: [{ id: CREDIT, page: 3, textHash: "new" }],
      reworded: [],
    });
  });

  it("opens a rule that changed, with what it said before", () => {
    expect(
      reconcilePoints({ found: [found(LONGER), found(GIFTS)], known: [known(CREDIT)] }),
    ).toMatchObject({
      added: [{ words: GIFTS }],
      gone: [],
      reworded: [{ earlierWords: CREDIT, id: CREDIT, words: LONGER }],
    });
  });

  it("remembers the first words when a rule changes twice before anybody looked", () => {
    const { reworded } = reconcilePoints({
      found: [found("Store credit is offered from day 31 to day 365.")],
      known: [known(LONGER, { earlierWords: CREDIT })],
    });

    expect(reworded).toMatchObject([{ earlierWords: CREDIT }]);
  });

  it("says which rules a page stopped saying, and never matches across documents", () => {
    expect(
      reconcilePoints({ found: [found(CREDIT, { sourceId: "handbook" })], known: [known(CREDIT)] }),
    ).toMatchObject({ added: [{ sourceId: "handbook" }], gone: [CREDIT], kept: [], reworded: [] });
  });

  it("reads a rule once, though the page says it twice", () => {
    const { added } = reconcilePoints({
      found: [found(GIFTS), found(GIFTS, { page: 4 })],
      known: [],
    });

    expect(added).toHaveLength(1);
  });
});
