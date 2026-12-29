import { describe, expect, it } from "vitest";
import { type BandReplacement, replaceBandInGraph } from "./replace-band";

const OLD = ["letters", "greetings", "articles", "food", "adjectives", "directions"];
const NEW = ["meet", "drink", "way", "shop"];

function band(graphSkills: readonly string[]): BandReplacement {
  return {
    chapters: NEW.map((name) => ({
      chapterId: name,
      lessons: [{ id: `${name}-lesson`, title: name }],
      reading: null,
      skillId: name,
      title: name,
    })),
    courseId: "course",
    oldChapterIds: OLD,
    oldChaptersBySkill: new Map(graphSkills.map((name) => [name, [name]])),
    replacedBy: new Map<string, string | null>([
      ...OLD.map((name) => [name, null] as const),
      ["greetings", "meet"],
      ["food", "drink"],
      ["directions", "way"],
    ]),
  };
}

describe("a plan that follows a course from one of its chapters", () => {
  it.each([
    { start: "letters", studies: NEW },
    { start: "food", studies: ["drink", "way", "shop"] },
    // Nothing teaches adjectives now, so it goes on from what came after them.
    { start: "adjectives", studies: ["way", "shop"] },
  ])("goes on from where $start was", ({ start, studies }) => {
    const planned = OLD.slice(OLD.indexOf(start));

    const graph = replaceBandInGraph({
      band: band(planned),
      graph: {
        courseOutline: { courseId: "course", levels: ["beginner"], startChapterId: start },
        skills: planned.map((name) => ({
          area: null,
          courseIds: ["course"],
          lessons: 2,
          name,
          round: 0,
          skillId: name,
          weight: null,
        })),
      },
    });

    expect(graph?.courseOutline?.startChapterId).toBe(studies[0]);
    expect(graph?.skills.map((skill) => skill.name)).toStrictEqual(studies);
  });
});
