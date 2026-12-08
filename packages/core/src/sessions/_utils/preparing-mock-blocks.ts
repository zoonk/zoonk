import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import "server-only";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { isScheduledPaperComplete } from "../../exams/mocks/_utils/mock-complete";
import { loadMockEssays } from "../../exams/mocks/_utils/mock-essays";
import { planWeeklyMock } from "../../exams/mocks/_utils/plan-weekly-mock";
import { readScheduledStructure } from "../../exams/mocks/_utils/read-mock-structure";
import { listMockWrittenRequests } from "../../exams/mocks/written-parts";
import { hasMockWriting } from "../../exams/mocks/written-test-plan";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
} from "../../library/exams/words/learner-exam";
import { readBlockPayload } from "../block-payload";
import { type DayBlockInput } from "./day-block-view";

export async function loadPreparingMockPositions({
  blocks,
  blueprint,
  client = prisma,
  goal,
  localDate,
}: {
  blocks: readonly (Pick<DayBlockInput, "kind" | "payload"> &
    Partial<Pick<DayBlockInput, "position" | "status">>)[];
  blueprint?: LearnerExamBlueprint | null;
  client?: TransactionClient;
  goal: Goal | null;
  localDate: Date;
}): Promise<Set<number>> {
  if (!goal) {
    return new Set();
  }

  const mocks = blocks.flatMap((block, index) => {
    if ((block.status && block.status !== "pending") || block.kind !== "checkpoint") {
      return [];
    }

    const { checkpoint, skillIds } = readBlockPayload(block);

    return checkpoint?.mock
      ? [
          {
            identity: checkpoint.mockIdentity,
            position: block.position ?? index,
            skillIds,
            written: checkpoint.written === true,
          },
        ]
      : [];
  });

  if (mocks.length === 0) {
    return new Set();
  }

  const [exam, savedPlan] = await readDatabaseFacts(
    client,
    () =>
      blueprint === undefined && goal.examBlueprintId
        ? loadLearnerBlueprint(
            { examBlueprintId: goal.examBlueprintId, language: goal.language },
            client,
          )
        : blueprint,
    () =>
      client.plan.findUnique({
        select: { graph: true, settings: true },
        where: { goalId: goal.id },
      }),
  );

  const structure = readScheduledStructure({
    blueprint: exam ?? null,
    date: localDate,
    goal,
    settings: savedPlan?.settings,
  });

  const asksWriting = mocks.some(
    ({ identity, written }) =>
      listMockWrittenRequests({
        shape: {
          day: identity?.day ?? null,
          kind: written || identity?.fullLength ? "full" : "half",
        },
        structure,
      }).length > 0,
  );

  const essays = asksWriting ? await loadMockEssays({ client, goal, userId: goal.userId }) : [];

  const positions = await readDatabaseFacts(
    client,
    ...mocks.map(({ position, identity, skillIds, written }) => async () => {
      if (written) {
        const shape = { day: identity?.day ?? null, kind: "written" };
        return hasMockWriting({ essays, shape, structure }) ? [] : [position];
      }

      const plan = await planWeeklyMock({
        client,
        goal,
        graph: savedPlan?.graph,
        identity,
        skillIds,
        structure,
        today: localDate,
        userId: goal.userId,
      });

      const shape = { day: plan.day, kind: plan.fullLength ? "full" : "half" };

      return isScheduledPaperComplete(plan, hasMockWriting({ essays, shape, structure }))
        ? []
        : [position];
    }),
  );

  return new Set(positions.flat());
}
