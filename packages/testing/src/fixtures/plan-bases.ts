import { randomUUID } from "node:crypto";
import { daysAfterLearnerToday, goalFixture, planFixture, planItemFixture } from "./goals";
import { libraryChapterFixture } from "./library-chapters";
import { chapterLessonFixture, lessonSkillFixture, libraryLessonFixture } from "./library-lessons";
import { skillFixture, skillPrerequisiteFixture } from "./skills";
import { examBlueprintFixture } from "./sources";

const AREA = "Biology";
const LESSONS_PER_SKILL = 3;

const GRAPH_LESSONS = 40;

const TOPICS = [
  { base: "Cell structure", name: "Heredity" },
  { base: "Living things", name: "Ecology" },
] as const;

/** A settled placement gives the plan an item for the first POST to lay out; reads don't. */
const SETTLED = "Scientific method";

/** Bases first, as the graph teaches prerequisites before what builds on them. */
const SKILL_NAMES = [
  SETTLED,
  ...TOPICS.map((topic) => topic.base),
  ...TOPICS.map((topic) => topic.name),
];

function biologyExamFixture() {
  const frequency = ({ level, topic }: { level: "high" | "low"; topic: string }) => ({
    appearances: null,
    basis: "Past papers",
    citation: { passage: topic, sourceId: "papers" },
    level,
    subject: AREA,
    topic,
  });

  return examBlueprintFixture({
    name: "Biology exam",
    structure: {
      formats: [],
      mock: null,
      rules: [],
      subjects: [
        {
          citation: { passage: AREA, sourceId: "notice" },
          name: AREA,
          questions: null,
          topics: SKILL_NAMES,
          weight: null,
        },
      ],
    },
    topicFrequency: [
      frequency({ level: "high", topic: SETTLED }),
      ...TOPICS.map((topic) => frequency({ level: "low", topic: topic.base })),
      ...TOPICS.map((topic) => frequency({ level: "high", topic: topic.name })),
    ],
  });
}

async function createSkill({
  chapterId,
  index,
  name,
}: {
  chapterId: string;
  index: number;
  name: string;
}) {
  const isBase = TOPICS.some((topic) => topic.base === name);
  const level = isBase ? "beginner" : "intermediate";
  const skill = await skillFixture({ level, name: `${name} ${randomUUID()}` });

  const lessons = await Promise.all(
    Array.from({ length: LESSONS_PER_SKILL }, (_, lessonIndex) =>
      libraryLessonFixture({
        estimatedMinutes: 3,
        homeChapterId: chapterId,
        title: `${name} ${lessonIndex + 1} ${randomUUID()}`,
      }),
    ),
  );

  await Promise.all(
    lessons.flatMap((lesson, position) => [
      chapterLessonFixture({
        chapterId,
        lessonId: lesson.id,
        position: index * LESSONS_PER_SKILL + position,
      }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    ]),
  );

  return { name, skillId: skill.id };
}

export async function goalWithBasesFixture({ userId }: { userId: string }) {
  const [chapter, blueprint] = await Promise.all([
    libraryChapterFixture({ title: AREA }),
    biologyExamFixture(),
  ]);

  const skills = await Promise.all(
    SKILL_NAMES.map((name, index) => createSkill({ chapterId: chapter.id, index, name })),
  );

  const byName = new Map(skills.map((skill) => [skill.name, skill.skillId]));

  const goal = await goalFixture({
    details: { placementDeclined: true },
    examBlueprintId: blueprint.id,
    kind: "exam",
    targetDate: daysAfterLearnerToday({ days: 30, timeZone: "UTC" }),
    timezone: "UTC",
    title: "Biology exam",
    userId,
  });

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: skills.map((skill) => ({
        area: AREA,
        lessons: GRAPH_LESSONS,
        name: skill.name,
        round: 0,
        skillId: skill.skillId,
        topics: [skill.name],
        weight: null,
      })),
    },
  });

  await Promise.all([
    planItemFixture({
      completedAt: new Date(),
      kind: "lesson",
      planId: plan.id,
      position: 0,
      skillId: byName.get(SETTLED) ?? null,
      status: "testedOut",
      titleSnapshot: SETTLED,
    }),
    ...TOPICS.map((topic) =>
      skillPrerequisiteFixture({
        prerequisiteId: byName.get(topic.base) ?? "",
        skillId: byName.get(topic.name) ?? "",
      }),
    ),
  ]);

  return { bases: TOPICS.map((topic) => ({ skillId: byName.get(topic.base) ?? "" })), goal };
}
