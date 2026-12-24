import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, and, found, queryRows, related, sql } from "@zoonk/db";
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
import { renameOpenUndo } from "./rename-open-undo";
import {
  type ExamRenames,
  examRenames,
  renameGraphNames,
  renameSettingNames,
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
  const graphs = await tx.orm.public.ExamSkillGraph.where({ examBlueprintId })
    .where(inLanguage(language))
    .select("graph", "id")
    .all();

  await Promise.all(
    graphs.map(async (stored) => {
      const graph = await settleStoredAreas(tx, {
        before: stored.graph,
        graph: renameGraphNames(stored.graph, names),
        outline,
      });

      if (isJsonObject(graph) && hasUnplacedAreas(outline, storedSkills(graph))) {
        const goal = await tx.orm.public.Goal.where({ examBlueprintId })
          .where(inLanguage(language))
          .orderBy((row) => row.id.asc())
          .select("userId")
          .first();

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
        await found(
          tx.orm.public.ExamSkillGraph.where({ id: stored.id }).updateAll({
            graph: storedJson.parse(graph),
          }),
        );
      }
    }),
  );
}

async function renamePlans(
  tx: TransactionClient,
  { examBlueprintId, language, names, outline }: PlanRenameInput,
): Promise<void> {
  const plans = await tx.orm.public.Plan.where((plan) =>
    plan.goal.some((goal) =>
      and(goal.examBlueprintId.eq(examBlueprintId), inLanguage(language)(goal)),
    ),
  )
    .select("graph", "id", "settings")
    .include("goal", (goal) => goal.select("userId"))
    .all();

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
          userId: related(plan.goal).userId,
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
        await found(
          tx.orm.public.Plan.where({ id: plan.id }).updateAll((current, { fns }) => ({
            inputVersion: fns.add(current.inputVersion, 1),
            ...(!isDeepStrictEqual(graph, plan.graph) && { graph: storedJson.parse(graph) }),
            ...(!isDeepStrictEqual(settings, plan.settings) && {
              settings: storedJson.parse(settings),
            }),
          })),
        );
      }

      await renameOpenUndo(tx, plan.id, [names, { areas: settled, topics: new Map() }]);
    }),
  );

  const changes = await tx.orm.public.PlanChange.where((planChange) =>
    planChange.planId.in(plans.map((plan) => plan.id)),
  )
    .select("id", "payload")
    .all();

  await Promise.all(
    changes.flatMap((change) => {
      const payload = renamePlanChangeNames(change.payload, names.areas);

      return isDeepStrictEqual(payload, change.payload)
        ? []
        : [
            found(
              tx.orm.public.PlanChange.where({ id: change.id }).updateAll({
                payload: storedJson.parse(payload),
              }),
            ),
          ];
    }),
  );
}

async function renameResults(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const results = await tx.orm.public.ExamResult.where({ examBlueprintId })
    .where((result) => result.goal.some(inLanguage(language)))
    .select("examName", "id")
    .all();

  const renamed = results.flatMap((result) => {
    const examName = names.result.get(result.examName);
    return examName && examName !== result.examName ? [{ examName, id: result.id }] : [];
  });

  for (const [examName, rows] of Map.groupBy(renamed, (row) => row.examName)) {
    // oxlint-disable-next-line no-await-in-loop -- One statement per new name, in turn on the transaction's one connection.
    await tx.orm.public.ExamResult.where((examResult) =>
      examResult.id.in(rows.map((row) => row.id)),
    ).updateAndCount({ examName });
  }
}

async function renameWritingItems(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const items = await tx.orm.public.Item.where({ examBlueprintId, format: "essay" })
    .where(inLanguage(language))
    .select("content", "id")
    .all();

  for (const item of items) {
    const content = renameWritingNames(item.content, names);

    if (!isDeepStrictEqual(content, item.content)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await found(
        tx.orm.public.Item.where({ id: item.id }).updateAll({ content: storedJson.parse(content) }),
      );
    }
  }
}

async function renameListeningSets(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const sets = await tx.orm.public.ItemSet.where({ examBlueprintId, kind: "audio" })
    .where(inLanguage(language))
    .select("content", "id")
    .all();

  for (const set of sets) {
    const content = renameListeningTask(set.content, names.names);

    if (!isDeepStrictEqual(content, set.content)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await found(
        tx.orm.public.ItemSet.where({ id: set.id }).updateAll({
          content: storedJson.parse(content),
        }),
      );
    }
  }
}

async function renameHistories(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
) {
  // A running mock's writes hold its learner while they rewrite the mock's snapshot, so the learners
  // lock first: a write can't put back the old names after this rename.
  await queryRows(
    sql`
    SELECT id FROM users WHERE id IN (
      SELECT user_id FROM goals
      WHERE exam_blueprint_id=${examBlueprintId}::uuid AND lower(split_part(replace(language,'_','-'),'-',1))=${language})
    ORDER BY id FOR NO KEY UPDATE`,
    {},
    tx,
  );

  const mocks = await queryRows(
    sql`
    SELECT m.id, m.conditions, m.result FROM mock_exams m JOIN goals g ON g.id=m.goal_id
    WHERE m.exam_blueprint_id=${examBlueprintId}::uuid
      AND lower(split_part(replace(g.language,'_','-'),'-',1))=${language}
    ORDER BY m.id FOR UPDATE OF m`,
    {
      conditions: "pg/jsonb@1",
      id: "pg/text@1",
      result: { codecId: "pg/jsonb@1", nullable: true },
    },
    tx,
  );

  await Promise.all(
    mocks.flatMap((mock) => {
      const result = renameMockNames(mock.result, names);
      const conditions = renameMockNames(mock.conditions, names);
      const resultChanged = !isDeepStrictEqual(result, mock.result);
      const conditionsChanged = !isDeepStrictEqual(conditions, mock.conditions);

      return resultChanged || conditionsChanged
        ? [
            found(
              tx.orm.public.MockExam.where({ id: mock.id }).updateAll({
                ...(resultChanged && { result: storedJson.parse(result) }),
                ...(conditionsChanged && { conditions: storedJson.parse(conditions) }),
              }),
            ),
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
