import { describe, expect, it } from "vitest";
import { type StageRow, findHere, findOpening, foldFarPlaces, listStagePlaces } from "./stage-rows";

/** A plan of `count` stages with the learner in `current`, and a Trickster closing every third. */
function listPlaces({ count, current }: { count: number; current: number }) {
  const stages = Array.from({ length: count }, (_, index): StageRow => {
    const number = index + 1;
    const ahead = number === current ? "current" : "todo";
    const state = number < current ? "done" : ahead;

    return {
      closer:
        number % 3 === 0
          ? { kind: "trickster", planItemId: null, state: state === "done" ? "done" : "todo" }
          : null,
      id: number,
      lastNumber: number,
      lessonsDone: 0,
      lessonsTotal: 5,
      number,
      picture: null,
      state,
      subject: null,
      title: `Stage ${number}`,
    };
  });

  return listStagePlaces({ here: findHere(stages), stages });
}

function fold({ count, current }: { count: number; current: number }) {
  const places = listPlaces({ count, current });
  return { places, ...foldFarPlaces({ opening: findOpening(places), places }) };
}

describe(foldFarPlaces, () => {
  it("keeps every stage already walked and the next ones, and folds the rest", () => {
    const { far, near, places } = fold({ count: 300, current: 40 });

    expect([...near, ...far]).toStrictEqual(places);
    expect(near[0]?.stage.number).toBe(1);
    expect(near.at(-1)?.stage.number).toBe(48);
  });

  it("keeps what closes a stage with it", () => {
    for (const current of [1, 2, 3]) {
      const { far, near } = fold({ count: 300, current });

      expect(far[0]?.kind).toBe("stage");
      expect(far[0]?.stage.number).toBe((near.at(-1)?.stage.number ?? 0) + 1);
    }
  });

  it("folds nothing when only a few stages would be left out", () => {
    expect(fold({ count: 12, current: 1 }).far).toStrictEqual([]);
    expect(fold({ count: 300, current: 290 }).far).toStrictEqual([]);
  });

  it("folds nothing once every stage is done", () => {
    expect(fold({ count: 300, current: 301 }).far).toStrictEqual([]);
  });
});
