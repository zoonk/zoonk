import { describe, expect, it } from "vitest";
import { type Answer } from "./draw-card.ts";
import { type TrackedCard, trackCards } from "./track-cards.ts";

/** One frame every 200 ms. A dot is a frame where the card wasn't read. */
function watch(frames: string) {
  let tracked: TrackedCard[] = [];

  return frames.split("").map((letter, i) => {
    const cards =
      letter === "." ? [] : [{ answer: letter as Answer, corners: [], number: 7, sureness: 1 }];

    tracked = trackCards({ at: i * 200, cards, tracked });

    return tracked[0]?.answer ?? "-";
  });
}

describe("a card over several frames", () => {
  it("answers once it's steady, keeps it while hidden and takes a changed mind", () => {
    expect(watch("BB.B......").join("")).toBe("---BBBBBBB");
    expect(watch("AAAA..CCCCCCCCC").join("")).toBe("--AAAAAAAAACCCC");
  });

  it("never answers a side it only passed or one that keeps changing", () => {
    expect(watch("A.BCDDDDDDDDD").join("")).toBe("-----------DD");
    expect(watch("ABABABABAB").join("")).toBe("----------");
  });
});
