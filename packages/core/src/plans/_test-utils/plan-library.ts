import { type CourseLevel, type Skill } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture, skillPrerequisiteFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { blueprintStructure } from "../../library/exams/_test-utils/exam-structure";
import { type PlanGraph } from "../path/plan-state";

type SkillSpec = {
  area?: string;
  /** Index of the skill this one builds on. */
  builds?: number;
  /** 0 leaves it to a placeholder of `size` lessons. */
  lessons: number;
  level?: CourseLevel;
  round?: number;
  size?: number;
  weight?: number;
};

export async function planLibraryFixture({
  chapterPerSkill = false,
  rounds = ["Basics"],
  skills,
}: {
  /** Groups each skill's lessons in a chapter of its own instead of one chapter per round. */
  chapterPerSkill?: boolean;
  rounds?: string[];
  skills: SkillSpec[];
}) {
  // Plans teach a title once, so two libraries in one test need lesson titles of their own.
  const [libraryId] = crypto.randomUUID().split("-");

  const chapterNames = chapterPerSkill ? skills.map((_, index) => `Skill ${index + 1}`) : rounds;

  const chapters = await Promise.all(
    chapterNames.map((name, index) =>
      libraryChapterFixture({ title: `${name} chapter ${index + 1}` }),
    ),
  );

  const created: Skill[] = await Promise.all(
    skills.map((spec, index) =>
      skillFixture({ level: spec.level ?? null, name: `Planned skill ${index + 1}` }),
    ),
  );

  const lessons = await Promise.all(
    skills.flatMap((spec, skillIndex) =>
      Array.from({ length: spec.lessons }, async (_, lessonIndex) => {
        const chapter = chapters[chapterPerSkill ? skillIndex : (spec.round ?? 0)];

        const lesson = await libraryLessonFixture({
          estimatedMinutes: 3,
          homeChapterId: chapter?.id ?? null,
          title: `Lesson ${skillIndex + 1}.${lessonIndex + 1} ${libraryId}`,
        });

        await Promise.all([
          chapter
            ? chapterLessonFixture({
                chapterId: chapter.id,
                lessonId: lesson.id,
                position: skillIndex * 100 + lessonIndex,
              })
            : null,
          lessonSkillFixture({ lessonId: lesson.id, skillId: created[skillIndex]?.id ?? "" }),
        ]);

        return lesson;
      }),
    ),
  );

  await Promise.all(
    skills.flatMap((spec, index) => {
      const skillId = created[index]?.id;
      const prerequisiteId = spec.builds === undefined ? undefined : created[spec.builds]?.id;

      return skillId && prerequisiteId
        ? [skillPrerequisiteFixture({ prerequisiteId, skillId })]
        : [];
    }),
  );

  const graph: PlanGraph = {
    skills: skills.map((spec, index) => ({
      area: spec.area ?? null,
      lessons: spec.size ?? Math.max(1, spec.lessons),
      name: created[index]?.name ?? "",
      round: spec.round ?? 0,
      skillId: created[index]?.id ?? "",
      weight: spec.weight ?? null,
    })),
  };

  return { chapters, graph, lessons, skills: created };
}

export async function topicExamFixture(skills: (SkillSpec & { area: string; topic: string })[]) {
  const areas = [...new Set(skills.map((skill) => skill.area))];

  const [blueprint, library] = await Promise.all([
    examBlueprintFixture({
      structure: blueprintStructure({
        subjects: areas.map((area) => ({
          citation: { passage: "Conteúdo programático", sourceId: "notice" },
          name: area,
          questions: 10,
          topics: skills.filter((skill) => skill.area === area).map((skill) => skill.topic),
          weight: null,
        })),
      }),
    }),
    planLibraryFixture({ rounds: ["Basics", "Further"], skills }),
  ]);

  const graph = {
    ...library.graph,
    skills: library.graph.skills.map((skill, index) => ({
      ...skill,
      topics: [skills[index]?.topic ?? ""],
    })),
  };

  return { blueprint, graph, library };
}

export async function unplannedGoalFixture({
  settings = {},
  ...attrs
}: Parameters<typeof goalFixture>[0] & { settings?: object }) {
  const goal = await goalFixture(attrs);
  const plan = await planFixture({ goalId: goal.id, settings });

  return { goal, plan };
}
