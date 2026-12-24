import "server-only";
import { type LanguageConversation, and, or, prisma } from "@zoonk/db";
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

  const calls = prisma.orm.public.LanguageConversation.where({
    goalId: goal.id,
    status: "completed",
    userId,
  })
    .where((call) => and(call.endedAt.isNotNull(), call.startedAt.isNotNull()))
    .where(await outsideRunningMock(userId));

  const anchor = cursor ? await calls.where({ id: cursor }).select("endedAt", "id").first() : null;
  const endedAt = anchor?.endedAt;

  if (cursor && !endedAt) {
    return { status: "notFound" };
  }

  const rows = await calls
    .with(
      (older) =>
        anchor &&
        endedAt &&
        older.where((call) =>
          or(call.endedAt.lt(endedAt), and(call.endedAt.eq(endedAt), call.id.lt(anchor.id))),
        ),
    )
    .orderBy([(call) => call.endedAt.desc(), (call) => call.id.desc()])
    .limit(PAGE_SIZE + 1)
    .all();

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
