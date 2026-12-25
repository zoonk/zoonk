import "server-only";
import { GENERATED_ITEM_SCHEMAS } from "@zoonk/ai/tasks/items/item-schemas";
import { type RecallQuestion, toRecallQuestion } from "@zoonk/ai/tasks/items/recall-question";
import { db, desc } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { readLearnerExamContent, toLearnerExamGoal } from "../../library/exams/words/learner-exam";
import { toItemSetStimulus } from "../../library/items/check-item-set-keys";
import { getPublicItemFilter } from "../../library/items/item-field";
import { parseItemSetContent } from "../../library/items/item-set-content";
import { ITEM_WRITING_SKILL_SELECT } from "../../library/items/item-writing-skill";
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
    db.query.items.findMany({
      columns: { content: true, format: true, mockOnly: true },
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: {
        ...(ownerId
          ? {}
          : {
              OR: [
                getPublicItemFilter(),
                ...(privateBlueprintId ? [{ examBlueprintId: privateBlueprintId }] : []),
              ],
            }),
        skillId,
      },
      with: { set: { columns: { content: true, kind: true } } },
    }),
    db.query.steps.findMany({
      columns: { content: true, kind: true, sentenceId: true, wordId: true },
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: {
        ...CURRENT_STEPS,
        OR: [{ skillId }, { lesson: { skills: { skillId } }, skillId: { isNull: true } }],
        lesson: ownerId
          ? { OR: [{ visibility: "public" }, { ownerId }] }
          : { visibility: "public" },
      },
      with: {
        lesson: {
          columns: {},
          with: {
            sentences: {
              columns: { translation: true },
              with: { sentence: { columns: { id: true, sentence: true } } },
            },
            words: {
              columns: { translation: true },
              with: { word: { columns: { id: true, word: true } } },
            },
          },
        },
      },
    }),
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
  const lessons = steps.flatMap((step) => readLessonRecallQuestions(step));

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
    db.query.goals.findFirst({
      columns: { details: true, kind: true, language: true, userId: true },
      where: { id: goalId },
      with: { examBlueprint: true },
    }),
    db.query.skills.findMany({
      ...ITEM_WRITING_SKILL_SELECT,
      where: { id: { in: [...skillIds] } },
    }),
  ]);

  if (goal?.kind !== "exam") {
    return [];
  }

  const localized = await toLearnerExamGoal(goal, db, "store");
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
