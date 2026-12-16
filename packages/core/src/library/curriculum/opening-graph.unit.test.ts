import { describe, expect, it } from "vitest";
import { type GoalOpeningSkill, keepOpeningFirst, openCurriculum } from "./opening-graph";
import { type GoalSkillGraph } from "./save-goal-skills";

type GraphSkill = GoalSkillGraph["skills"][number];

function skill(attrs: Partial<GraphSkill> & Pick<GraphSkill, "key" | "name">): GraphSkill {
  return {
    area: "Immunology",
    course: "immunology",
    description: `${attrs.name}.`,
    estimatedLessons: 3,
    examWeight: null,
    level: "beginner",
    phase: 1,
    prerequisites: [],
    topics: [],
    ...attrs,
  };
}

const opening: GoalOpeningSkill = {
  course: { countrySpecific: false, id: "course-id", key: "immunology", title: "Immunology" },
  skill: {
    area: "Germs",
    description: "Tell a pathogen from a harmless microbe.",
    estimatedLessons: 4,
    id: "skill-id",
    key: "pathogens",
    level: "beginner",
    name: "Identify pathogens",
  },
};

describe(keepOpeningFirst, () => {
  it("holds the graph's first skill to the opening as saved", () => {
    const graph: GoalSkillGraph = {
      courses: [
        { countrySpecific: false, key: "immunology", levels: ["beginner"], title: "Immunology" },
      ],
      estimatedHours: 10,
      phases: [
        { estimatedHours: 5, milestone: "", title: "First steps" },
        { estimatedHours: 5, milestone: "", title: "Going further" },
      ],
      skills: [
        skill({ key: "antigens", name: "Explain antigens", prerequisites: ["pathogens"] }),
        skill({
          estimatedLessons: 6,
          key: "pathogens",
          name: "Spot pathogens",
          phase: 2,
          prerequisites: ["antigens"],
        }),
      ],
    };

    const kept = keepOpeningFirst({ graph, opening });

    expect(kept.graph.skills).toStrictEqual([
      {
        area: "Immunology",
        course: "immunology",
        description: "Tell a pathogen from a harmless microbe.",
        estimatedLessons: 6,
        examWeight: null,
        key: "pathogens",
        level: "beginner",
        libraryId: "skill-id",
        name: "Identify pathogens",
        outcome: false,
        phase: 1,
        prerequisites: [],
        topics: [],
      },
      graph.skills[0],
    ]);

    expect(kept.graph.courses).toStrictEqual(graph.courses);
    expect(kept.courseIdsByKey).toStrictEqual({ immunology: "course-id" });
    expect(kept.idsByKey).toStrictEqual({ pathogens: "skill-id" });
  });

  it("adds the opening and its course when the graph left them out", () => {
    const graph: GoalSkillGraph = {
      courses: [{ countrySpecific: false, key: "biology", levels: ["beginner"], title: "Biology" }],
      estimatedHours: 5,
      phases: [{ estimatedHours: 5, milestone: "", title: "First steps" }],
      skills: [skill({ course: "biology", key: "cells", name: "Describe a cell" })],
    };

    const kept = keepOpeningFirst({ graph, opening });

    expect(kept.graph.skills.map((item) => [item.key, item.area, item.course])).toStrictEqual([
      ["pathogens", "Germs", "immunology"],
      ["cells", "Immunology", "biology"],
    ]);

    expect(kept.graph.courses.map((course) => course.key)).toStrictEqual(["immunology", "biology"]);
  });

  it("teaches what the opening builds on before it, in the first phase", () => {
    const graph: GoalSkillGraph = {
      courses: [
        { countrySpecific: false, key: "immunology", levels: ["beginner"], title: "Immunology" },
      ],
      estimatedHours: 10,
      phases: [
        { estimatedHours: 5, milestone: "", title: "First steps" },
        { estimatedHours: 5, milestone: "", title: "Going further" },
      ],
      skills: [
        skill({ key: "pathogens", name: "Spot pathogens", prerequisites: ["cells"] }),
        skill({ key: "vaccines", name: "Explain vaccines", prerequisites: ["pathogens"] }),
        skill({ key: "microscope", name: "Use a microscope", phase: 2 }),
        skill({ key: "cells", name: "Describe a cell", phase: 2, prerequisites: ["microscope"] }),
        skill({ key: "tissues", name: "Describe tissues", phase: 2, prerequisites: ["cells"] }),
      ],
    };

    const kept = keepOpeningFirst({ graph, opening });

    expect(
      kept.graph.skills.map((item) => [item.key, item.phase, item.prerequisites]),
    ).toStrictEqual([
      ["microscope", 1, []],
      ["cells", 1, ["microscope"]],
      ["pathogens", 1, ["cells"]],
      ["vaccines", 1, ["pathogens"]],
      ["tissues", 2, ["cells"]],
    ]);
  });
});

describe(openCurriculum, () => {
  const curriculum = {
    courseIdsByKey: { travel: "travel-course" } as Record<string, string>,
    graph: {
      courses: [{ countrySpecific: false, key: "travel", levels: ["beginner"], title: "Travel" }],
      estimatedHours: 5,
      phases: [{ estimatedHours: 5, milestone: "", title: "First steps" }],
      skills: [
        skill({ course: "travel", key: "menus", name: "Read a menu" }),
        skill({ course: "travel", key: "greet", name: "Greet someone", phase: 2, topics: ["Hi"] }),
      ],
    } satisfies GoalSkillGraph,
    idsByKey: { greet: "skill-id", menus: "menus-id" } as Record<string, string>,
  };

  it("moves a skill the shared graph has to the front with its topics, and leaves that graph as it was", () => {
    const before = structuredClone(curriculum);
    const opened = openCurriculum({ curriculum, opening });

    expect(opened.graph.skills).toMatchObject([
      { key: "greet", name: "Greet someone", phase: 1, topics: ["Hi"] },
      { key: "menus" },
    ]);

    expect(opened.courseIdsByKey[opened.graph.skills[0]?.course ?? ""]).toBe("course-id");
    expect(opened.idsByKey).toStrictEqual(curriculum.idsByKey);
    expect(curriculum).toStrictEqual(before);
  });

  it("adds a skill the graph lacks, under its own course", () => {
    const opened = openCurriculum({
      curriculum: {
        ...curriculum,
        idsByKey: { greet: "other-id", menus: "menus-id" } as Record<string, string>,
      },
      opening,
    });

    const [first] = opened.graph.skills;

    expect(opened.graph.skills).toHaveLength(3);
    expect(first).toMatchObject({ name: "Identify pathogens", phase: 1 });
    expect(opened.idsByKey[first?.key ?? ""]).toBe("skill-id");
    expect(opened.courseIdsByKey[first?.course ?? ""]).toBe("course-id");
  });
});
