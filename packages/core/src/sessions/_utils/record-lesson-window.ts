import "server-only";
import {
  type Attempt,
  type Goal,
  type LearningEvent,
  type StepKind,
  type TransactionClient,
  and,
  executeSql,
  found,
  jsonAt,
  sql,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { levelTestOutLevelSchema } from "../../language/level-test/level-test-contract";
import { recordLanguageLessonWindow } from "../../language/levels/record-language-evidence";
import { getStepLanguageSkill } from "../../language/levels/skill-level-rules";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { availableLevelTestOut } from "../../learner/test-out/_utils/level-topics";
import { getRunStudySessionId } from "../../lesson-player/_utils/lesson-runs";
import { toIsoDate } from "../../plans/path/plan-date";
import { type ClosedLivingPlanWindow, recordLivingPlanAnswers } from "./living-plan-window";

async function selectPlacementOffer({
  goal,
  now,
  tx,
  userId,
  window,
}: {
  goal: Pick<Goal, "id" | "timezone">;
  now: Date;
  tx: TransactionClient;
  userId: string;
  window: ClosedLivingPlanWindow | null;
}) {
  if (window?.result !== "easy" || window.streak < 2) {
    return null;
  }

  const { id: goalId } = goal;

  const candidate = levelTestOutLevelSchema.safeParse(window.levelTestOut).data;

  const level = await availableLevelTestOut({
    goalId,
    levels: candidate ? [candidate] : [],
    now,
    timeZone: getAnswerTimeZone({ goal }),
    tx,
    userId,
  });

  if (level) {
    return { goalId, kind: "levelTestOut", level } as const;
  }

  return window.streak === 2 ? ({ goalId, kind: "quick" } as const) : null;
}

export async function recordLessonWindowAnswer(
  tx: TransactionClient,
  {
    attempt,
    kind,
    lessonId,
    run: knownRun,
  }: {
    attempt: Attempt;
    kind: StepKind;
    lessonId: string;
    run?: Pick<LearningEvent, "contentIds" | "id">;
  },
): Promise<void> {
  const { answeredAt: at, id, isCorrect, skillId, stepId, userId } = attempt;

  if (!stepId) {
    return;
  }

  const prior = await tx.orm.public.Attempt.where((row) =>
    and(row.id.neq(id), row.stepId.eq(stepId), row.userId.eq(userId)),
  )
    .select("id")
    .first();

  if (prior) {
    return;
  }

  const run =
    knownRun ??
    (await tx.orm.public.LearningEvent.where((row, tools) =>
      and(
        jsonAt(tools, row.contentIds, ["lessonId"]).eq(lessonId),
        row.endedAt.isNull(),
        row.kind.eq("lesson"),
        row.userId.eq(userId),
      ),
    )
      .orderBy((row) => row.startedAt.desc())
      .select("contentIds", "id")
      .first());

  if (!run) {
    return;
  }

  const sessionId = getRunStudySessionId(run);

  const session = sessionId
    ? await tx.orm.public.StudySession.where({ id: sessionId, userId })
        .select("goalId", "localDate")
        .first()
    : null;

  const sessionGoalId = session?.goalId;

  const goal = await tx.orm.public.Goal.where({ status: "active", userId })
    .where((row) =>
      and(
        row.kind.in(["learn", "language"]),
        sessionGoalId
          ? row.id.eq(sessionGoalId)
          : row.plan.some((plan) => plan.items.some({ lessonId })),
      ),
    )
    .orderBy([(row) => row.updatedAt.desc(), (row) => row.id.asc()])
    .select("details", "id", "kind", "livingPlanWindow", "targetLanguage", "timezone", "updatedAt")
    .first();

  if (!goal) {
    return;
  }

  const answers = [{ isCorrect, skillId }];

  const closed = await saveLessonWindow(tx, {
    answers,
    at,
    goal,
    kind,
    sessionDay: session ? toIsoDate(session.localDate) : undefined,
    userId,
  });

  if (closed?.at !== at.toISOString()) {
    return;
  }

  const placementOffer = await selectPlacementOffer({ goal, now: at, tx, userId, window: closed });

  if (placementOffer) {
    await executeSql(
      sql`
      UPDATE learning_events
      SET content_ids = jsonb_set(content_ids, '{placementOffer}', ${JSON.stringify(placementOffer)}::jsonb)
      WHERE id = ${run.id}::uuid AND user_id = ${userId}::uuid
        AND ended_at IS NULL
    `,
      tx,
    );
  }
}

async function saveLessonWindow(
  tx: TransactionClient,
  {
    answers,
    at,
    goal,
    kind,
    sessionDay,
    userId,
  }: {
    answers: Parameters<typeof recordLivingPlanAnswers>[0]["answers"];
    at: Date;
    goal: Pick<
      Goal,
      "details" | "id" | "kind" | "livingPlanWindow" | "targetLanguage" | "updatedAt"
    >;
    kind: StepKind;
    sessionDay?: string;
    userId: string;
  },
) {
  if (goal.kind === "language") {
    const skill = getStepLanguageSkill(kind);

    return goal.targetLanguage && skill
      ? recordLanguageLessonWindow(tx, {
          answers,
          at,
          details: isJsonObject(goal.details) ? goal.details : {},
          language: goal.targetLanguage,
          sessionDay,
          skill,
          userId,
        })
      : null;
  }

  const window = recordLivingPlanAnswers({
    answers,
    at,
    sessionDay,
    stored: goal.livingPlanWindow,
  });

  await found(
    tx.orm.public.Goal.where({ id: goal.id }).updateAll({
      livingPlanWindow: window,
      updatedAt: goal.updatedAt,
    }),
  );

  return window.total === 0 ? window.closed : null;
}
