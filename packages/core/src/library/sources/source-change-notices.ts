import { type SourceChangeNotice, and, jsonAt, or, prisma } from "@zoonk/db";
import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getSourceCacheTag } from "../../cache/tags";
import { goalsOf, toLearnerScope } from "../../learner/_utils/learner-scope";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { parsePlanChangePayload } from "../../plans/_utils/plan-change-payload";
import { NOTICE_SOURCE } from "../../plans/plan-change-contract";
import { getLearnerSession } from "../../users/get-session";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { loadLearnerExamCaptionReader } from "../exams/words/learner-exam";
import { createSourceChangeNotice } from "./content-review-flags";

const NOTICE_DAYS = 14;
const MAX_GOAL_NOTICES = 3;

export type SourceNoticeInput = {
  contentHash: string;
  fields: string[];
  language: string;
  message: string;
  previousHash: string;
  provenance: LibraryProvenance;
  revision: number;
  sourceId: string;
};

/**
 * Covers the owed change a check read at `revision`; null when another run already covered it or
 * the page changed again since, which leaves the newer change owed. Record exam notices through
 * `saveExamBlueprint` so the notice and blueprint commit together.
 */
export function recordSourceChangeNotice(
  input: SourceNoticeInput,
): Promise<SourceChangeNotice | null> {
  const { provenance, revision, ...notice } = input;

  return prisma.transaction(async (tx) => {
    const count = await tx.orm.public.Source.where({
      id: notice.sourceId,
      unnoticedRevision: revision,
    }).updateAndCount((current, { fns }) => ({
      noticeFailures: 0,
      unnoticedChangedAt: null,
      unnoticedChanges: null,
      unnoticedFromHash: null,
      unnoticedRevision: fns.add(current.unnoticedRevision, 1),
    }));

    if (count === 0) {
      return null;
    }

    return createSourceChangeNotice({
      data: { ...notice, examBlueprintId: null, ...toProvenanceData(provenance) },
      tx,
    });
  });
}

/**
 * Internal workflow bridge: a notice run that failed after its retries. It moves the count on from
 * the one its check read, so a retry of this write counts the failure once, and a page that changed
 * since keeps its fresh attempts.
 */
export async function recordFailedSourceNotice({
  noticeFailures,
  revision,
  sourceId,
}: {
  noticeFailures: number;
  revision: number;
  sourceId: string;
}): Promise<void> {
  await prisma.orm.public.Source.where({
    id: sourceId,
    noticeFailures,
    unnoticedRevision: revision,
  }).updateAndCount({ noticeFailures: noticeFailures + 1 });
}

async function listNoticesInPlanChanges(goalId: string): Promise<Set<string>> {
  const changes = await prisma.orm.public.PlanChange.where((row, tools) =>
    and(
      jsonAt(tools, row.payload, ["source"]).eq(NOTICE_SOURCE),
      row.plan.some((plan) => plan.goalId.eq(goalId)),
    ),
  )
    .select("payload")
    .all();

  return new Set(
    changes.flatMap((change) => parsePlanChangePayload(change.payload).noticeId ?? []),
  );
}

export type GoalChangeNoticesResult =
  | { notices: SourceChangeNotice[]; status: "ready" }
  | { status: "notFound" | "unauthorized" };

function getNewsStart({
  goal,
  now,
}: {
  goal: { createdAt: Date; plan: { noticeWaitEndedAt: Date | null } | null };
  now: number;
}): Date {
  const waitEnded = goal.plan?.noticeWaitEndedAt?.getTime() ?? 0;
  return new Date(Math.max(goal.createdAt.getTime(), waitEnded, now - NOTICE_DAYS * MS_PER_DAY));
}

export async function listGoalChangeNotices({
  goalId,
}: {
  goalId: string;
}): Promise<GoalChangeNoticesResult> {
  "use cache: private";

  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const goal = isUuid(goalId)
    ? await prisma.orm.public.Goal.where(goalsOf(toLearnerScope(session)))
        .where({ id: goalId })
        .select("createdAt", "examBlueprintId", "id", "language")
        .include("examBlueprint", (examBlueprint) => examBlueprint.select("id", "language"))
        .include("plan", (plan) => plan.select("noticeWaitEndedAt"))
        .first()
    : null;

  if (!goal) {
    return { status: "notFound" };
  }

  const now = await getRequestInstant();
  const since = getNewsStart({ goal, now: now.getTime() });

  const [notices, answered] = await Promise.all([
    prisma.orm.public.SourceChangeNotice.where((notice) =>
      and(
        or(
          ...(goal.examBlueprintId ? [notice.examBlueprintId.eq(goal.examBlueprintId)] : []),
          and(
            notice.examBlueprintId.isNull(),
            notice.source.some((source) => source.goalSources.some({ goalId: goal.id })),
          ),
        ),
        notice.createdAt.gte(since),
      ),
    )
      .orderBy((notice) => notice.createdAt.desc())
      .limit(MAX_GOAL_NOTICES)
      .all(),
    listNoticesInPlanChanges(goal.id),
  ]);

  cacheTag(...notices.map((notice) => getSourceCacheTag(notice.sourceId)));

  const say = goal.examBlueprint
    ? await loadLearnerExamCaptionReader({ blueprint: goal.examBlueprint, language: goal.language })
    : null;

  return {
    notices: notices
      .filter((notice) => !answered.has(notice.id))
      .flatMap((notice) => {
        const message =
          say && notice.examBlueprintId
            ? say({ kind: "changeNotice", text: notice.message })
            : notice.message;

        return message ? [{ ...notice, message }] : [];
      }),
    status: "ready",
  };
}
