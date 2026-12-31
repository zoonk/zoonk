import { describe, expect, it } from "vitest";
import { type FullTestTopic, chooseFullTestTopic, listShownTopicIds } from "./full-focus-search";
import { buildSkillGraph } from "./placement-graph";

type FullTestAnswer = Parameters<typeof listShownTopicIds>[0]["answers"][number];
type TopicAttrs = Partial<FullTestTopic> & { builds?: string[]; id: string };

function fullTest(attrs: TopicAttrs[], { everyTopic = false } = {}) {
  const topics = attrs.map(({ builds: _builds, ...topic }): FullTestTopic => ({
    belief: 0.5,
    lessons: 10,
    missed: null,
    questions: 3,
    subject: "Law",
    ...topic,
  }));

  const graph = buildSkillGraph(
    attrs.map(({ builds = [], id, subject = "Law" }, order) => ({
      id,
      order,
      prerequisiteIds: builds,
      round: 0,
      sectionTitle: subject,
    })),
  );

  const shares = new Map([
    ["Law", 0.6],
    ["Math", 0.4],
  ]);

  const read = (answers: FullTestAnswer[]) => ({ answers, everyTopic, graph, topics });

  return {
    /** The topics asked, in order, when `knows` says which the learner has. */
    ask: (knows: (id: string) => boolean) => {
      const answers: FullTestAnswer[] = [];
      const next = () => chooseFullTestTopic({ ...read(answers), isAskable: () => true, shares });

      for (let skillId = next(); skillId !== null; skillId = next()) {
        answers.push({ correct: knows(skillId), skillId });
      }

      return {
        asked: answers.map((answer) => answer.skillId),
        shown: listShownTopicIds(read(answers)),
      };
    },
    shown: (answers: FullTestAnswer[]) => listShownTopicIds(read(answers)),
  };
}

describe("the full Focus test", () => {
  it("asks a topic twice while it's answered right, and shows the basics it builds on", () => {
    const { ask } = fullTest([
      { id: "basics" },
      { builds: ["basics"], id: "contracts" },
      { id: "numbers", subject: "Math" },
    ]);

    expect(ask(() => true)).toStrictEqual({
      asked: ["contracts", "contracts", "numbers", "numbers", "basics"],
      shown: ["contracts", "numbers", "basics"],
    });
  });

  it("checks the basics it only inferred, and keeps the ones missed", () => {
    const { ask } = fullTest([
      { id: "terms" },
      { builds: ["terms"], id: "clauses" },
      { builds: ["clauses"], id: "contracts" },
    ]);

    expect(ask((id) => id !== "terms")).toStrictEqual({
      asked: ["contracts", "contracts", "terms", "clauses"],
      shown: ["contracts", "clauses"],
    });
  });

  it("asks every subject before it goes back to one, and never a missed topic again", () => {
    const { ask } = fullTest([
      { id: "a" },
      { id: "b" },
      { id: "x", subject: "Math" },
      { id: "y", subject: "Math" },
    ]);

    expect(ask(() => false)).toStrictEqual({ asked: ["a", "x", "b", "y"], shown: [] });
  });

  it("moves on from a subject whose first three answers are misses", () => {
    const { ask } = fullTest(Array.from({ length: 9 }, (_, index) => ({ id: String(index) })));

    expect(ask(() => false).asked).toHaveLength(3);
  });

  it("asks every topic of the learner's own material and infers none", () => {
    const { ask } = fullTest(
      [{ id: "1" }, { builds: ["1"], id: "2" }, { id: "3" }, { id: "4" }, { id: "5" }],
      { everyTopic: true },
    );

    expect(new Set(ask(() => false).asked).size).toBe(5);
    expect(ask((id) => id === "2").shown).toStrictEqual(["2"]);
  });

  it("keeps a basic topic the learner missed, however well they know what builds on it", () => {
    const right = [
      { correct: true, skillId: "contracts" },
      { correct: true, skillId: "contracts" },
    ];

    const missedBefore = fullTest([
      { id: "basics", missed: "before" },
      { builds: ["basics"], id: "contracts" },
    ]);

    const missedNow = fullTest([{ id: "basics" }, { builds: ["basics"], id: "contracts" }]);

    expect(missedBefore.shown(right)).toStrictEqual(["contracts"]);

    expect(missedNow.shown([{ correct: false, skillId: "basics" }, ...right])).toStrictEqual([
      "contracts",
    ]);
  });
});
