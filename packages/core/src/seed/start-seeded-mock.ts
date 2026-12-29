import "server-only";
import {
  type Goal,
  type TransactionClient,
  db,
  foundRow,
  matching,
  sameAs,
  tables,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { readExamPicks } from "../exams/choices/exam-choices";
import { listPracticeWritingTasks } from "../exams/essays/_utils/practice-writing-tasks";
import { getWritingScope } from "../exams/essays/_utils/writing-scope";
import { type WritingRequest } from "../exams/essays/writing-supply";
import { showMockChoice } from "../exams/mocks/_utils/mock-items";
import { getAskedItemIds } from "../exams/mocks/_utils/mock-sections";
import { findPlanMock } from "../exams/mocks/_utils/owned-mock";
import { getWrittenPartMinimum } from "../exams/scoring/written-points";
import { parseChoiceItem } from "../learner/_utils/choice-items";
import { getWritingSkillIds } from "../learner/writing-skills";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
} from "../library/exams/words/learner-exam";
import { parseItemContent } from "../library/items/item-content";
import { promptContent } from "../library/items/write-writing-item";
import { readWritingPool } from "../library/items/writing-prompt-pool";
import { parsePlanGraph } from "../plans/path/plan-state";
import { SEEDED_MOCK_RUN_ID } from "./persona-run-id";

/** Each area gets the whole paper's count: how a paper splits across areas is decided at its start. */
export async function writeOwnQuestions({
  goal,
  perArea,
  tx,
}: {
  goal: Pick<Goal, "examBlueprintId" | "id" | "language">;
  perArea: number;
  tx: TransactionClient;
}): Promise<string[]> {
  const plan = foundRow(
    await tx.query.plans.findFirst({ columns: { graph: true }, where: { goalId: goal.id } }),
  );

  const areaOf = new Map(
    parsePlanGraph(plan.graph).skills.map(({ area, skillId }) => [skillId, area]),
  );

  const templates = await tx.query.items.findMany({
    orderBy: { id: "asc" },
    where: {
      examBlueprintId: sameAs(goal.examBlueprintId),
      format: "multipleChoice",
      heldFor: { isNull: true },
      language: goal.language,
      retiredAt: { isNull: true },
      setId: { isNull: true },
      skillId: { in: [...areaOf.keys()] },
    },
  });

  const byArea = Map.groupBy(templates, ({ skillId }) => areaOf.get(skillId) ?? null);

  const questions = [...byArea.values()].flatMap((area) =>
    Array.from({ length: perArea }, (_, index) => area[index % area.length]).flatMap((template) =>
      template && isJsonObject(template.content)
        ? [
            {
              content: template.content,
              difficulty: template.difficulty,
              examBlueprintId: goal.examBlueprintId,
              format: template.format,
              heldFor: "mock" as const,
              id: crypto.randomUUID(),
              language: goal.language,
              model: template.model,
              promptVersion: template.promptVersion,
              runId: SEEDED_MOCK_RUN_ID,
              skillId: template.skillId,
            },
          ]
        : [],
    ),
  );

  if (questions.length > 0) {
    await tx.insert(tables.items).values(questions);
  }

  return questions.map((question) => question.id);
}

/**
 * A prompt for each written task a paper asks, from the Library's essay for the exam, as the prompt
 * writer saves one, so a start finds it without a model call. `sitOwnQuestions` writes them.
 */
export async function draftOwnPrompts({
  blueprint,
  goal,
  requests,
}: {
  blueprint: LearnerExamBlueprint | null;
  goal: Pick<Goal, "examBlueprintId" | "id" | "language" | "userId">;
  requests: readonly WritingRequest[];
}) {
  if (requests.length === 0 || !blueprint) {
    return [];
  }

  // The exam's whole structure, as the prompt writer reads it: a mock's leaves out what the learner didn't pick.
  const { structure } = readLearnerExamContent(blueprint);

  const [plan, template] = await Promise.all([
    db.query.plans
      .findFirst({ columns: { graph: true, settings: true }, where: { goalId: goal.id } })
      .then(foundRow),
    db.query.items.findFirst({
      orderBy: { id: "asc" },
      where: {
        examBlueprintId: sameAs(goal.examBlueprintId),
        format: "essay",
        language: goal.language,
        retiredAt: { isNull: true },
        setId: { isNull: true },
      },
    }),
  ]);

  const essay = template && parseItemContent({ content: template.content, format: "essay" });

  if (!template || essay?.format !== "essay") {
    throw new Error("A written mock needs the exam's essay in the seed's Library.");
  }

  const graph = parsePlanGraph(plan.graph);
  const tasks = listPracticeWritingTasks({ classTest: false, structure });

  const prompts = await Promise.all(
    requests.map(async ({ count, taskKey }) => {
      const task = tasks.find(({ key }) => key === taskKey);
      const [skillId] = task ? getWritingSkillIds({ graph, section: task.section, structure }) : [];

      if (!task || !skillId || !goal.examBlueprintId) {
        throw new Error(`The seed can't write a prompt for the written task ${taskKey}.`);
      }

      const pool = await readWritingPool({
        blueprintId: goal.examBlueprintId,
        language: goal.language,
        scope: getWritingScope({ picks: readExamPicks(plan.settings), structure, task }),
        taskKey,
      });

      const { paper: _paper, subjects: _subjects, ...writtenTask } = task;

      const criteria = task.grading.criteria.map(({ id, points, text }) => ({
        id,
        name: text,
        points,
      }));

      const content = promptContent({
        data: {
          aspects: criteria.map(({ id, name, points }) => ({
            criterionId: id,
            description: name,
            kind: "judgedScale" as const,
            points,
            steps: null,
          })),
          assessedSkillIds: [skillId],
          context: essay.content.context ?? null,
          criteria,
          keyPoints: essay.content.keyPoints,
          question: essay.content.question,
          sampleOutline: essay.content.sampleOutline,
          title: task.description,
        },
        partMinimum: getWrittenPartMinimum({ structure, taskKey }),
        placement: pool.placement,
        skills: [{ id: skillId, name: task.description }],
        task: writtenTask,
      });

      return Array.from({ length: count }, () => ({
        content,
        examBlueprintId: goal.examBlueprintId,
        format: "essay" as const,
        id: crypto.randomUUID(),
        language: goal.language,
        model: template.model,
        promptVersion: template.promptVersion,
        runId: SEEDED_MOCK_RUN_ID,
        skillId,
      }));
    }),
  );

  return prompts.flat();
}

/** For a write of a whole paper's questions: hundreds of rows, which a busy machine's disk can hold up. */
export const PAPER_TIMEOUT = { timeoutMs: 60_000 };

/**
 * Sits a mock from questions, and prompts for its written tasks, written for one copy alone.
 * They're written, drawn by `start` and retired in the caller's transaction, so no other
 * learner's mock, or another test, ever sees them: a retired question stays with the sitting
 * that holds it.
 */
export async function sitOwnQuestions<Started>({
  goal,
  perArea,
  prompts = [],
  start,
  tx,
}: {
  goal: Pick<Goal, "examBlueprintId" | "id" | "language">;
  perArea: number;
  /** Prompts for the paper's written tasks, from `draftOwnPrompts`. */
  prompts?: Awaited<ReturnType<typeof draftOwnPrompts>>;
  start: () => Promise<Started>;
  tx: TransactionClient;
}): Promise<Started> {
  const questions = await writeOwnQuestions({ goal, perArea, tx });

  if (prompts.length > 0) {
    await tx.insert(tables.items).values(prompts);
  }

  const started = await start();

  await tx
    .delete(tables.items)
    .where(matching.items({ id: { in: [...questions] }, mockUses: false }));

  await tx
    .update(tables.items)
    .set({ retiredAt: new Date() })
    .where(matching.items({ id: { in: [...questions, ...prompts.map((prompt) => prompt.id)] } }));

  return started;
}

/**
 * Answers every multiple-choice question of the running mock right, as saved drafts. The learner
 * still hands it in, so the result is the one core's hand-in gives someone who knew it all: the
 * plan's offer to skip what they already know included.
 */
export async function answerSeededMock({
  blockId,
  userId,
}: {
  blockId: string;
  userId: string;
}): Promise<void> {
  const owned = await findPlanMock({ id: blockId, userId });
  const mock = owned?.mock;

  if (mock?.status !== "active") {
    throw new Error("The seeded mock isn't running.");
  }

  const asked = getAskedItemIds(mock.conditions).map((entry) => entry.itemId);
  const items = await db.query.items.findMany({ where: { id: { in: [...asked] } } });

  const answers = items.flatMap((row) => {
    const item = parseChoiceItem(row);

    if (item?.format !== "multipleChoice") {
      return [];
    }

    const shown = showMockChoice({ item, mock });
    const options = shown.format === "multipleChoice" ? shown.content.options : [];

    return [
      {
        answer: { selectedIndex: options.findIndex((option) => option.isCorrect) },
        changes: 1,
        durationMs: 30_000,
        flagged: false,
        itemId: row.id,
        mockExamId: mock.id,
        revision: crypto.randomUUID(),
      },
    ];
  });

  if (answers.length > 0) {
    await db.insert(tables.mockExamAnswers).values(answers);
  }
}
