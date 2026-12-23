import { assert, boolean, option as maybe, nat, property, record } from "fast-check";
import { describe, expect, it } from "vitest";
import { mergeContent } from "./merge-content";

function option(id: string, isCorrect: boolean, text = id) {
  return { id, isCorrect, reason: `Why ${id}`, text };
}

const was = {
  options: [option("a", true), option("b", false)],
  question: "Which one?",
  title: "Old",
};

type Pair = { id: string; left: string; why: string };

/** Every text names the pair it's about, so one that lands on another shows. */
function toPair(id: string): Pair {
  return { id, left: `${id} left`, why: "" };
}

type Change = Record<"drop" | "explain" | "reword", number | null> &
  Record<"add" | "swap", boolean>;

const move = record<Change>({
  add: boolean(),
  drop: maybe(nat(2)),
  explain: maybe(nat(2)),
  reword: maybe(nat(2)),
  swap: boolean(),
});

const PAIRS = ["France", "Italy", "Japan"].map((id) => toPair(id));

function change(who: string, { add, drop, explain, reword, swap }: Change) {
  const pairs = PAIRS.map((pair, index) => ({
    ...pair,
    ...(index === explain && { why: `${pair.id} why by ${who}` }),
    ...(index === reword && { left: `${pair.id} left by ${who}` }),
  })).filter((_, index) => index !== drop);

  return [
    ...(swap ? pairs.toReversed() : pairs),
    ...(add ? [toPair(who === "me" ? "Peru" : "Chile")] : []),
  ];
}

/** What someone wrote that the start didn't say. */
function wroteIn(pairs: readonly Pair[]): string[] {
  const texts = pairs.flatMap(({ left, why }) => [left, why]);
  return texts.filter((text) => text.includes(" by "));
}

describe(mergeContent, () => {
  it.each([true, false])(
    "keeps every explanation with its own pair, or says both changed it, with ids: %s",
    async (hasIds) => {
      const strip = (pairs: readonly Pair[]) => ({
        fields: { pairs: pairs.map(({ id, ...pair }) => (hasIds ? { id, ...pair } : pair)) },
      });

      await assert(
        property(move, move, (first, second) => {
          const [mine, theirs] = [change("me", first), change("them", second)];

          const { conflicts, content } = mergeContent({
            mine: strip(mine),
            theirs: strip(theirs),
            was: strip(PAIRS),
          });

          const { pairs } = content.fields as { pairs: Pair[] };
          const texts = JSON.stringify(content);
          const wrote = conflicts.length > 0 ? [] : [...wroteIn(mine), ...wroteIn(theirs)];

          const strays = pairs.filter(
            ({ left, why }) => why !== "" && why.split(" ")[0] !== left.split(" ")[0],
          );

          expect(strays).toStrictEqual([]);
          expect(wrote.filter((text) => !texts.includes(text))).toStrictEqual([]);
        }),
        { numRuns: 2000 },
      );
    },
  );

  it("says so when the step someone marked as the mistake is one I deleted", () => {
    const steps = ["s1", "s2", "s3", "s4"].map((id) => ({ id, text: id }));
    const before = { fields: { errorStepId: "s1", steps } };

    expect(
      mergeContent({
        mine: { fields: { errorStepId: "s1", steps: steps.filter(({ id }) => id !== "s2") } },
        theirs: { fields: { errorStepId: "s2", steps } },
        was: before,
      }).conflicts,
    ).toStrictEqual([["fields", "errorStepId"]]);
  });

  it("joins two people's edits of different lines, one that took a line off included", () => {
    const { title: _title, ...untitled } = was;

    expect(
      mergeContent({
        mine: { ...untitled, question: "Mine?" },
        theirs: { ...was, options: [option("a", true, "Theirs"), option("b", false)] },
        was,
      }),
    ).toStrictEqual({
      conflicts: [],
      content: { options: [option("a", true, "Theirs"), option("b", false)], question: "Mine?" },
    });
  });

  it("keeps mine and names the line when both changed it", () => {
    expect(
      mergeContent({ mine: { ...was, title: "Mine" }, theirs: { ...was, title: "Theirs" }, was }),
    ).toStrictEqual({ conflicts: [["title"]], content: { ...was, title: "Mine" } });
  });

  // Joined option by option, two people picking another right answer would leave two right ones.
  it.each([
    { theirs: [option("a", false), option("b", false), option("c", true)], what: "right answer" },
    { theirs: [option("a", true)], what: "answers" },
  ])("never mixes two versions of a question's $what", ({ theirs }) => {
    const mine = { ...was, options: [option("a", false), option("b", true)] };

    expect(mergeContent({ mine, theirs: { ...was, options: theirs }, was })).toStrictEqual({
      conflicts: [["options"]],
      content: mine,
    });
  });
});
