import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, eq, foundRow, matching, sql, tables } from "@zoonk/db";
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
import {
  renameListeningTask,
  renameMockNames,
  renamePlanChangeNames,
  renameSettingNames,
} from "./rename-named-values";
import { renameOpenUndo } from "./rename-open-undo";
import {
  type ExamRenames,
  examRenames,
  renameGraphNames,
  renameWritingNames,
} from "./rename-stored-names";
import { renameWritingAttempts } from "./rename-writing-attempts";
import {
  listSettledAreaNames,
  renameLessonSubjects,
  settleStoredAreas,
  storedSkills,
} from "./settle-stored-areas";

type RenameInput = {
  examBlueprintId: string;
  language: string;
  names: ExamRenames;
  outline: ReturnType<typeof toExamOutline>;
};

type PlanRenameInput = Omit<RenameInput, "names"> & {
  names: Pick<ExamRenames, "areas" | "topics">;
};

const storedJson = z.record(z.string(), z.json());

async function renameSharedGraphs(
  tx: TransactionClient,
  { examBlueprintId, language, names, outline }: PlanRenameInput,
): Promise<void> {
  const graphs = await tx.query.examSkillGraphs.findMany({
    columns: { graph: true, id: true },
    where: { OR: inLanguage(language), examBlueprintId },
  });

  await Promise.all(
    graphs.map(async (stored) => {
      const graph = await settleStoredAreas(tx, {
        before: stored.graph,
        graph: renameGraphNames(stored.graph, names),
        outline,
      });

      if (isJsonObject(graph) && hasUnplacedAreas(outline, storedSkills(graph))) {
        const goal = await tx.query.goals.findFirst({
          columns: { userId: true },
          orderBy: { id: "asc" },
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
        foundRow(
          await tx
            .update(tables.examSkillGraphs)
            .set({ graph: storedJson.parse(graph) })
            .where(eq(tables.examSkillGraphs.id, stored.id))
            .returning({ id: tables.examSkillGraphs.id }),
        );
      }
    }),
  );
}

async function renamePlans(
  tx: TransactionClient,
  { examBlueprintId, language, names, outline }: PlanRenameInput,
): Promise<void> {
  const plans = await tx.query.plans.findMany({
    columns: { graph: true, id: true, settings: true },
    where: { goal: { OR: inLanguage(language), examBlueprintId } },
    with: { goal: { columns: { userId: true } } },
  });

  await Promise.all(
    plans.map(async (plan) => {
      const renamed = renameGraphNames(plan.graph, names);
      const graph = await settleStoredAreas(tx, { before: plan.graph, graph: renamed, outline });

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

      const settled = listSettledAreaNames({ after: graph, before: renamed });
      const settings = renameSettingNames(renameSettingNames(plan.settings, names.areas), settled);
      const areas = new Map([...names.areas, ...settled]);

      await renameLessonSubjects(
        tx,
        plan.id,
        new Map([...areas].map(([from, to]) => [from, settled.get(to) ?? to])),
      );

      if (!isDeepStrictEqual(graph, plan.graph) || !isDeepStrictEqual(settings, plan.settings)) {
        // It refuses a save prepared with the old names. A new `version` would also retire the open Undo.
        foundRow(
          await tx
            .update(tables.plans)
            .set({
              inputVersion: sql`${tables.plans.inputVersion} + 1`,
              ...(!isDeepStrictEqual(graph, plan.graph) && { graph: storedJson.parse(graph) }),
              ...(!isDeepStrictEqual(settings, plan.settings) && {
                settings: storedJson.parse(settings),
              }),
            })
            .where(eq(tables.plans.id, plan.id))
            .returning({ id: tables.plans.id }),
        );
      }

      await renameOpenUndo(tx, plan.id, [names, { areas: settled, topics: new Map() }]);
    }),
  );

  const changes = await tx.query.planChanges.findMany({
    columns: { id: true, payload: true },
    where: { planId: { in: plans.map((plan) => plan.id) } },
  });

  await Promise.all(
    changes.flatMap((change) => {
      const payload = renamePlanChangeNames(change.payload, names.areas);

      return isDeepStrictEqual(payload, change.payload)
        ? []
        : [
            tx
              .update(tables.planChanges)
              .set({ payload: storedJson.parse(payload) })
              .where(eq(tables.planChanges.id, change.id))
              .returning({ id: tables.planChanges.id })
              .then(foundRow),
          ];
    }),
  );
}

async function renameResults(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const results = await tx.query.examResults.findMany({
    columns: { examName: true, id: true },
    where: { examBlueprintId, goal: { OR: inLanguage(language) } },
  });

  const renamed = results.flatMap((result) => {
    const examName = names.result.get(result.examName);
    return examName && examName !== result.examName ? [{ examName, id: result.id }] : [];
  });

  for (const [examName, rows] of Map.groupBy(renamed, (row) => row.examName)) {
    // oxlint-disable-next-line no-await-in-loop -- One statement per new name, in turn on the transaction's one connection.
    await tx
      .update(tables.examResults)
      .set({ examName })
      .where(matching.examResults({ id: { in: rows.map((row) => row.id) } }));
  }
}

async function renameWritingItems(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const items = await tx.query.items.findMany({
    columns: { content: true, id: true },
    where: { OR: inLanguage(language), examBlueprintId, format: "essay" },
  });

  for (const item of items) {
    const content = renameWritingNames(item.content, names);

    if (!isDeepStrictEqual(content, item.content)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx
        .update(tables.items)
        .set({ content: storedJson.parse(content) })
        .where(eq(tables.items.id, item.id))
        .returning({ id: tables.items.id })
        .then(foundRow);
    }
  }
}

async function renameListeningSets(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const sets = await tx.query.itemSets.findMany({
    columns: { content: true, id: true },
    where: { OR: inLanguage(language), examBlueprintId, kind: "audio" },
  });

  for (const set of sets) {
    const content = renameListeningTask(set.content, names.names);

    if (!isDeepStrictEqual(content, set.content)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx
        .update(tables.itemSets)
        .set({ content: storedJson.parse(content) })
        .where(eq(tables.itemSets.id, set.id))
        .returning({ id: tables.itemSets.id })
        .then(foundRow);
    }
  }
}

async function renameHistories(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
) {
  // A running mock's writes hold its learner while they rewrite the mock's snapshot, so the learners
  // lock first: a write can't put back the old names after this rename.
  await tx.execute(sql`
    SELECT id FROM users WHERE id IN (
      SELECT user_id FROM goals
      WHERE exam_blueprint_id=${examBlueprintId}::uuid AND lower(split_part(replace(language,'_','-'),'-',1))=${language})
    ORDER BY id FOR NO KEY UPDATE`);

  const { rows: mocks } = await tx.execute<{
    id: string;
    conditions: unknown;
    result: unknown;
  }>(sql`
    SELECT m.id, m.conditions, m.result FROM mock_exams m JOIN goals g ON g.id=m.goal_id
    WHERE m.exam_blueprint_id=${examBlueprintId}::uuid
      AND lower(split_part(replace(g.language,'_','-'),'-',1))=${language}
    ORDER BY m.id FOR UPDATE OF m`);

  await Promise.all(
    mocks.flatMap((mock) => {
      const result = renameMockNames(mock.result, names);
      const conditions = renameMockNames(mock.conditions, names);
      const resultChanged = !isDeepStrictEqual(result, mock.result);
      const conditionsChanged = !isDeepStrictEqual(conditions, mock.conditions);

      return resultChanged || conditionsChanged
        ? [
            tx
              .update(tables.mockExams)
              .set({
                ...(resultChanged && { result: storedJson.parse(result) }),
                ...(conditionsChanged && { conditions: storedJson.parse(conditions) }),
              })
              .where(eq(tables.mockExams.id, mock.id))
              .returning({ id: tables.mockExams.id })
              .then(foundRow),
          ]
        : [];
    }),
  );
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
    changed.plans && renamePlanAreas(tx, input),
    changed.writing && renameWritingItems(tx, input),
    changed.writing && renameListeningSets(tx, input),
    changed.writing && renameWritingAttempts(tx, input),
    changed.results && renameResults(tx, input),
    changed.histories && renameHistories(tx, input),
    (changed.plans || changed.histories || changed.writing) &&
      renameLearnerRecords(tx, { ...input, names: names.areas }),
  ]);
}

export async function renamePlanAreas(tx: TransactionClient, input: PlanRenameInput) {
  await Promise.all([renameSharedGraphs(tx, input), renamePlans(tx, input)]);
}
