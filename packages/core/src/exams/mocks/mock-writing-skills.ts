import "server-only";
import { GENERATED_ITEM_SCHEMAS } from "@zoonk/ai/tasks/items/item-schemas";
import { type RecallQuestion, toRecallQuestion } from "@zoonk/ai/tasks/items/recall-question";
import { and, or, prisma, related } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { readLearnerExamContent, toLearnerExamGoal } from "../../library/exams/words/learner-exam";
import { toItemSetStimulus } from "../../library/items/check-item-set-keys";
import { getPublicItemFilter } from "../../library/items/item-field";
import { parseItemSetContent } from "../../library/items/item-set-content";
import { ITEM_WRITING_SKILL } from "../../library/items/item-writing-skill";
import { listPastQuestionExamples } from "../../library/items/past-question-examples";
import { getItemSituation, toSituationOpening } from "../../library/items/used-situations";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { getGoalItemExam } from "../../lookahead/item-exam";
import { type PlacementItemSkill } from "../../lookahead/placement-item-skills";
import { getWrongPenalty } from "../scoring/mock-scoring";
import { readLessonRecallQuestions } from "./mock-lesson-questions";

const MAX_MOCK_SITUATIONS = 32;

export type MockWritingSkill = PlacementItemSkill & {
  earlier: RecallQuestion[];
  wrongPenalty: number | null;
};

async function loadSkillHistory(
  skillId: string,
  ownerId: string | null,
  privateBlueprintId: string | null,
) {
  const [items, steps] = await Promise.all([
    prisma.orm.public.Item.where({ skillId })
      .with(
        (query) =>
          !ownerId &&
          query.where((item, tools) =>
            or(
              getPublicItemFilter()(item, tools),
              ...(privateBlueprintId ? [item.examBlueprintId.eq(privateBlueprintId)] : []),
            ),
          ),
      )
      .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
      .select("content", "format", "mockOnly")
      .include("set", (set) => set.select("content", "kind"))
      .all(),
    prisma.orm.public.Step.where(CURRENT_STEPS)
      .where((step) =>
        and(
          or(
            step.skillId.eq(skillId),
            and(
              step.lesson.some((lesson) => lesson.skills.some({ skillId })),
              step.skillId.isNull(),
            ),
          ),
          step.lesson.some((lesson) =>
            ownerId
              ? or(lesson.visibility.eq("public"), lesson.ownerId.eq(ownerId))
              : lesson.visibility.eq("public"),
          ),
        ),
      )
      .orderBy([(step) => step.createdAt.desc(), (step) => step.id.desc()])
      .select("content", "kind", "sentenceId", "wordId")
      .include("lesson", (lessons) =>
        lessons
          .select("id")
          .include("sentences", (links) =>
            links
              .select("translation")
              .include("sentence", (sentences) => sentences.select("id", "sentence")),
          )
          .include("words", (links) =>
            links.select("translation").include("word", (words) => words.select("id", "word")),
          ),
      )
      .all(),
  ]);

  const questions = items.flatMap((item) => {
    // A recall question reads only the words; a stored visual carries the source core drew it from.
    const parsed = GENERATED_ITEM_SCHEMAS[item.format].safeParse({
      ...(isJsonObject(item.content) && item.content),
      difficulty: "medium",
      format: item.format,
      visual: null,
    });

    if (!parsed.success) {
      return [];
    }

    const question = toRecallQuestion(parsed.data);
    const stimulus = item.set && toItemSetStimulus(parseItemSetContent(item.set));

    return [
      {
        example: {
          ...question,
          question: [stimulus, question.question].filter(Boolean).join("\n"),
        },
        reserve: item.mockOnly,
      },
    ];
  });

  const practice = questions.filter((item) => !item.reserve).map((item) => item.example);

  const lessons = steps.flatMap((step) => {
    const lesson = related(step.lesson);

    return readLessonRecallQuestions({
      ...step,
      lesson: {
        sentences: lesson.sentences.map((link) => ({ ...link, sentence: related(link.sentence) })),
        words: lesson.words.map((link) => ({ ...link, word: related(link.word) })),
      },
    });
  });

  return {
    earlier: [
      ...Array.from({ length: Math.max(practice.length, lessons.length) }, (_, index) =>
        [practice[index], lessons[index]].filter((entry) => entry !== undefined),
      ).flat(),
      ...questions.filter((item) => item.reserve).map((item) => item.example),
    ],
    usedSituations: [
      ...new Set([
        ...items.flatMap((item) => getItemSituation(item) ?? []),
        ...lessons.map((entry) => toSituationOpening(entry.question)),
      ]),
    ].slice(0, MAX_MOCK_SITUATIONS),
  };
}

/** Internal workflow bridge: the goal must come from the public boundary that created it. */
export async function loadMockWritingSkills({
  goalId,
  skillIds,
}: {
  goalId: string;
  skillIds: readonly string[];
}): Promise<MockWritingSkill[]> {
  const [goal, rows] = await Promise.all([
    prisma.orm.public.Goal.where({ id: goalId })
      .select("details", "kind", "language", "userId")
      .include("examBlueprint")
      .first(),
    prisma.orm.public.Skill.where((skill) => skill.id.in([...skillIds]))
      .select(...ITEM_WRITING_SKILL)
      .all(),
  ]);

  if (goal?.kind !== "exam") {
    return [];
  }

  const localized = await toLearnerExamGoal(goal, prisma, "store");
  const { examBlueprint: blueprint } = localized;
  const exam = getGoalItemExam(localized).exam;

  const byId = new Map(rows.map((row) => [row.id, row]));

  return Promise.all(
    skillIds
      .flatMap((id) => byId.get(id) ?? [])
      .filter((skill) => !skill.ownerId || skill.ownerId === goal.userId)
      .map(async (skill) => {
        const [pastQuestions, history] = await Promise.all([
          blueprint
            ? listPastQuestionExamples({
                examBlueprintId: blueprint.id,
                publicOnly: !skill.ownerId && blueprint.visibility === "public",
                skillIds: [skill.id],
              })
            : [],
          loadSkillHistory(
            skill.id,
            skill.ownerId,
            blueprint?.visibility === "private" ? blueprint.id : null,
          ),
        ]);

        return {
          ...skill,
          ...history,
          exam: exam && {
            ...exam,
            name: [exam.name, blueprint?.board].filter(Boolean).join(" — "),
            pastQuestions,
          },
          wrongPenalty: getWrongPenalty(
            blueprint ? readLearnerExamContent(blueprint).structure : null,
          ),
        };
      }),
  );
}
