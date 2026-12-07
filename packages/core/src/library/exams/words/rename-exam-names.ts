import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { z } from "zod";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { toExamOutline } from "../../curriculum/exam-curriculum-outline";
import { hasUnplacedAreas } from "../../curriculum/settle-notice-areas";
import { changedExamNames } from "./changed-exam-names";
import { type ExamText } from "./exam-text";
import { type ExamWords, localizeExam } from "./exam-words";
import { inLanguage } from "./lock-exam-language";
import { renameLearnerRecords } from "./rename-learner-records";
import { renameListeningTask, renameMockNames, renamePlanChangeNames } from "./rename-named-values";
import {
  type ExamRenames,
  examRenames,
  renameGraphNames,
  renameSettingNames,
  renameWeightedSubjects,
  renameWritingNames,
} from "./rename-stored-names";
import { renameWritingAttempts } from "./rename-writing-attempts";
import { settleStoredAreas, storedSkills } from "./settle-stored-areas";

type RenameInput = {
  examBlueprintId: string;
  language: string;
  names: ExamRenames;
  outline: ReturnType<typeof toExamOutline>;
};

const storedJson = z.record(z.string(), z.json());

async function renameSharedGraphs(
  tx: TransactionClient,
  { examBlueprintId, language, names, outline }: RenameInput,
): Promise<void> {
  const graphs = await tx.examSkillGraph.findMany({
    select: { graph: true, id: true },
    where: {
      OR: [
        ...inLanguage(language),
        { examBlueprint: { OR: inLanguage(language) }, language: null },
      ],
      examBlueprintId,
    },
  });

  await Promise.all(
    graphs.map(async (stored) => {
      const graph = await settleStoredAreas(tx, {
        before: stored.graph,
        graph: renameGraphNames(stored.graph, names),
        outline,
      });

      if (isJsonObject(graph) && hasUnplacedAreas(outline, storedSkills(graph))) {
        const goal = await tx.goal.findFirst({
          orderBy: { id: "asc" },
          select: { userId: true },
          where: { OR: inLanguage(language), examBlueprintId },
        });

        if (goal) {
          await oweFollowUps({
            db: tx,
            followUps: [
              {
                input: { examBlueprintId, id: stored.id, language, target: "shared" },
                kind: "placeExamSkills",
              },
            ],
            userId: goal.userId,
          });
        }
      }

      if (!isDeepStrictEqual(graph, stored.graph)) {
        await tx.examSkillGraph.update({
          data: { graph: storedJson.parse(graph) },
          where: { id: stored.id },
        });
      }
    }),
  );
}

async function renamePlans(
  tx: TransactionClient,
  { examBlueprintId, language, names, outline }: RenameInput,
): Promise<void> {
  const plans = await tx.plan.findMany({
    select: { goal: { select: { userId: true } }, graph: true, id: true, settings: true },
    where: { goal: { OR: inLanguage(language), examBlueprintId } },
  });

  await Promise.all(
    plans.map(async (plan) => {
      const graph = await settleStoredAreas(tx, {
        before: plan.graph,
        graph: renameGraphNames(plan.graph, names),
        outline,
      });

      if (isJsonObject(graph) && hasUnplacedAreas(outline, storedSkills(graph))) {
        await oweFollowUps({
          db: tx,
          followUps: [
            {
              input: { examBlueprintId, id: plan.id, language, target: "plan" },
              kind: "placeExamSkills",
            },
          ],
          userId: plan.goal.userId,
        });
      }

      const settings = renameSettingNames(plan.settings, names.names);

      if (!isDeepStrictEqual(graph, plan.graph) || !isDeepStrictEqual(settings, plan.settings)) {
        // A new version retires the Undo of the change before, whose snapshot keeps the old names.
        await tx.plan.update({
          data: {
            version: { increment: 1 },
            ...(!isDeepStrictEqual(graph, plan.graph) && { graph: storedJson.parse(graph) }),
            ...(!isDeepStrictEqual(settings, plan.settings) && {
              settings: storedJson.parse(settings),
            }),
          },
          where: { id: plan.id },
        });
      }
    }),
  );

  const changes = await tx.planChange.findMany({
    select: { id: true, payload: true },
    where: { planId: { in: plans.map((plan) => plan.id) } },
  });

  await Promise.all(
    changes.flatMap((change) => {
      const payload = renamePlanChangeNames(change.payload, names.names);

      return isDeepStrictEqual(payload, change.payload)
        ? []
        : [
            tx.planChange.update({
              data: { payload: storedJson.parse(payload) },
              where: { id: change.id },
            }),
          ];
    }),
  );
}

async function renameResults(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const results = await tx.examResult.findMany({
    select: { examName: true, id: true },
    where: { examBlueprintId, goal: { OR: inLanguage(language) } },
  });

  for (const result of results) {
    const examName = names.result.get(result.examName) ?? result.examName;

    if (examName !== result.examName) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.examResult.update({ data: { examName }, where: { id: result.id } });
    }
  }
}

async function renameWritingItems(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const items = await tx.item.findMany({
    select: { content: true, id: true },
    where: { OR: inLanguage(language), examBlueprintId, format: "essay" },
  });

  for (const item of items) {
    const content = renameWritingNames(item.content, names.names);

    if (!isDeepStrictEqual(content, item.content)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.item.update({
        data: { content: storedJson.parse(content) },
        where: { id: item.id },
      });
    }
  }
}

async function renameListeningSets(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const sets = await tx.itemSet.findMany({
    select: { content: true, id: true },
    where: { OR: inLanguage(language), examBlueprintId, kind: "audio" },
  });

  for (const set of sets) {
    const content = renameListeningTask(set.content, names.names);

    if (!isDeepStrictEqual(content, set.content)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.itemSet.update({
        data: { content: storedJson.parse(content) },
        where: { id: set.id },
      });
    }
  }
}

async function renameHistories(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
) {
  // A running mock's writes hold its learner while they rewrite the mock's snapshot, so the learners
  // lock first: a write can't put back the old names after this rename.
  await tx.$queryRaw`
    SELECT id FROM users WHERE id IN (
      SELECT user_id FROM goals
      WHERE exam_blueprint_id=${examBlueprintId}::uuid AND lower(split_part(replace(language,'_','-'),'-',1))=${language})
    ORDER BY id FOR NO KEY UPDATE`;

  const goals = await tx.$queryRaw<{ id: string; details: unknown }[]>`
    SELECT id, details FROM goals
    WHERE exam_blueprint_id=${examBlueprintId}::uuid AND lower(split_part(replace(language,'_','-'),'-',1))=${language}
    ORDER BY id FOR UPDATE`;

  const mocks = await tx.$queryRaw<{ id: string; conditions: unknown; result: unknown }[]>`
    SELECT m.id, m.conditions, m.result FROM mock_exams m JOIN goals g ON g.id=m.goal_id
    WHERE m.exam_blueprint_id=${examBlueprintId}::uuid
      AND lower(split_part(replace(g.language,'_','-'),'-',1))=${language}
    ORDER BY m.id FOR UPDATE OF m`;

  await Promise.all([
    ...goals.flatMap((goal) => {
      const details = renameWeightedSubjects(goal.details, names.names);

      return isDeepStrictEqual(details, goal.details)
        ? []
        : [
            tx.goal.update({
              data: { details: storedJson.parse(details) },
              where: { id: goal.id },
            }),
          ];
    }),
    ...mocks.flatMap((mock) => {
      const result = renameMockNames(mock.result, names.names);
      const conditions = renameMockNames(mock.conditions, names.names);
      const resultChanged = !isDeepStrictEqual(result, mock.result);
      const conditionsChanged = !isDeepStrictEqual(conditions, mock.conditions);

      return resultChanged || conditionsChanged
        ? [
            tx.mockExam.update({
              data: {
                ...(resultChanged && { result: storedJson.parse(result) }),
                ...(conditionsChanged && { conditions: storedJson.parse(conditions) }),
              },
              where: { id: mock.id },
            }),
          ]
        : [];
    }),
  ]);
}

export async function renameExamNames(
  tx: TransactionClient,
  {
    after,
    before,
    first = false,
    exam,
    examBlueprintId,
    language,
  }: {
    after: ExamWords;
    before: ExamWords;
    first?: boolean;
    exam: ExamText;
    examBlueprintId: string;
    language: string;
  },
): Promise<void> {
  const changed = changedExamNames(exam, before, after, first);

  if (!Object.values(changed).some(Boolean)) {
    return;
  }

  const names = examRenames({ after, before, exam });
  const localized = localizeExam(exam, after);
  const outline = toExamOutline({ ...localized, officialRole: exam.role });
  const input = { examBlueprintId, language: getBaseLanguage(language), names, outline };

  await Promise.all([
    changed.plans && renameSharedGraphs(tx, input),
    changed.writing && renameWritingItems(tx, input),
    changed.writing && renameListeningSets(tx, input),
    changed.writing && renameWritingAttempts(tx, { ...input, names: names.names }),
    changed.plans && renamePlans(tx, input),
    changed.results && renameResults(tx, input),
    changed.histories && renameHistories(tx, input),
    (changed.plans || changed.histories || changed.writing) &&
      renameLearnerRecords(tx, { ...input, names: names.names }),
  ]);
}
