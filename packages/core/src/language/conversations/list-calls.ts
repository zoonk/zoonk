import "server-only";
import { type Filter, type LanguageConversation, db, desc } from "@zoonk/db";
import { outsideRunningMock } from "../../exams/mocks/_utils/running-mock";
import {
  type LanguageViewGoalResult,
  resolveLanguageViewGoal,
} from "../../view-models/language/_utils/language-view-goal";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import { toConversationView } from "./_utils/conversation-view";
import { type CallHistory, type PastCall } from "./call-page-contract";

const PAGE_SIZE = 20;

function toPastCall(row: LanguageConversation): PastCall[] {
  const view = toConversationView({ row: { ...row, chapter: null } });

  if (!view?.result || !row.endedAt) {
    return [];
  }

  const { feedback } = view.result;
  const band = feedback?.kind === "speakingMock" ? feedback.overall : null;
  const criteria = feedback?.kind === "examSpeaking" ? feedback.criteria : null;

  return [
    {
      atLevel: criteria?.filter((mark) => mark.standing === "at").length ?? null,
      bandHigh: band?.bandHigh ?? null,
      bandLow: band?.bandLow ?? null,
      character: view.character.name,
      conversationId: view.id,
      endedAt: row.endedAt.toISOString(),
      level: view.level,
      rated: criteria?.length ?? null,
      title: view.title,
    },
  ];
}

type CallHistoryResult =
  | Exclude<LanguageViewGoalResult, { status: "ready" }>
  | { history: CallHistory; status: "ready" };

export async function listCalls({
  cursor,
  goalId,
}: { cursor?: string; goalId?: string } = {}): Promise<CallHistoryResult> {
  "use cache: private";
  const loaded = await resolveLanguageViewGoal(goalId);

  if (loaded.status !== "ready") {
    return loaded;
  }

  const { goal, userId } = loaded.context;

  const where = {
    endedAt: { isNotNull: true },
    goalId: goal.id,
    startedAt: { isNotNull: true },
    status: "completed",
    userId,
    ...(await outsideRunningMock(userId)),
  } satisfies Filter<"languageConversations">;

  const anchor = cursor
    ? await db.query.languageConversations.findFirst({
        columns: { endedAt: true, id: true },
        where: { ...where, id: cursor },
      })
    : null;

  if (cursor && !anchor?.endedAt) {
    return { status: "notFound" };
  }

  const rows = await db.query.languageConversations.findMany({
    limit: PAGE_SIZE + 1,
    orderBy: (row) => [desc(row.endedAt), desc(row.id)],
    where: {
      ...where,
      ...(anchor?.endedAt && {
        AND: [
          {
            OR: [
              { endedAt: { lt: anchor.endedAt } },
              { endedAt: { eq: anchor.endedAt }, id: { lt: anchor.id } },
            ],
          },
        ],
      }),
    },
  });

  const items = await inLearnerScript(
    rows.slice(0, PAGE_SIZE).flatMap((row) => toPastCall(row)),
    { language: goal.targetLanguage, userId },
  );

  return {
    history: {
      items,
      nextCursor: rows.length > PAGE_SIZE ? (rows[PAGE_SIZE - 1]?.id ?? null) : null,
    },
    status: "ready",
  };
}
