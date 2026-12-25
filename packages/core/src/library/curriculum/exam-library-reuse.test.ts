import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { applyLibraryReuse } from "../../../../ai/src/tasks/curriculum/_utils/library-skills";
import {
  type RawSkillGraph,
  normalizeSkillGraph,
} from "../../../../ai/src/tasks/curriculum/_utils/normalize-skill-graph";
import { saveExamGraph } from "./_test-utils/exam-graphs";
import { findExamLibrary } from "./exam-library-skills";

function rawReuse({
  index,
  name,
}: {
  index: number;
  name: string;
}): RawSkillGraph["skills"][number] {
  return {
    area: "Conhecimentos específicos",
    course: "subject",
    description: "Reused from the Library",
    estimatedLessons: 4,
    examWeight: 3,
    key: `skill-${index}`,
    level: "intermediate",
    name,
    outcome: false,
    phase: 1,
    prerequisites: [],
    reuse: `L${index + 1}`,
    topics: [`S1.${index + 1}`],
  };
}

describe("reusing Library skills in an exam graph", () => {
  it("never assigns a reused row to a distinct fresh skill with the same name words", async () => {
    const [course, reverse, newExam] = await Promise.all([
      courseFixture({ language: "pt", title: "Matemática" }),
      skillFixture({
        description: "Representar um número decimal como uma fração.",
        language: "pt",
        name: "Converter decimais em frações",
      }),
      examBlueprintFixture({ language: "pt" }),
    ]);

    await saveExamGraph([{ courseId: course.id, skillId: reverse.id }]);

    const { skills: listed } = await findExamLibrary({
      courseIdsByKey: { [course.id]: course.id },
      examBlueprintId: newExam.id,
      language: "pt",
    });

    expect(listed).toHaveLength(1);

    const library = listed.map(({ course: _course, ...skill }) => ({
      ...skill,
      course: "subject",
    }));

    const forward = {
      ...rawReuse({ index: 1, name: "Converter frações em decimais" }),
      description: "Representar uma fração como um número decimal.",
      reuse: null,
    };

    const graph = normalizeSkillGraph({
      courses: [
        { countrySpecific: false, key: "subject", levels: ["intermediate"], title: "Matemática" },
      ],
      phases: [{ milestone: "Base", title: "Base" }],
      skills: applyLibraryReuse({
        library,
        skills: [forward, rawReuse({ index: 0, name: reverse.name })],
      }),
    });

    expect(graph.skills.find((skill) => skill.libraryId === reverse.id)?.name).toBe(reverse.name);
  });
});
