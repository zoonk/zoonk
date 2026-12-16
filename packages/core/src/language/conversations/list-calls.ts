import "server-only";
import { type LanguageConversation, prisma } from "@zoonk/db";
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

  const { feedback, stars } = view.result;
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
      goals: view.objectives.length,
      level: view.level,
      met: view.objectives.filter((goal) => goal.met).length,
      rated: criteria?.length ?? null,
      stars: view.exam || view.examTask ? null : stars,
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
    endedAt: { not: null },
    goalId: goal.id,
    startedAt: { not: null },
    status: "completed" as const,
    userId,
    ...(await outsideRunningMock(userId)),
  };

  const anchor = cursor
    ? await prisma.languageConversation.findFirst({
        select: { endedAt: true, id: true },
        where: { ...where, id: cursor },
      })
    : null;

  if (cursor && !anchor?.endedAt) {
    return { status: "notFound" };
  }

  const rows = await prisma.languageConversation.findMany({
    orderBy: [{ endedAt: "desc" }, { id: "desc" }],
    take: PAGE_SIZE + 1,
    where: {
      ...where,
      ...(anchor?.endedAt && {
        AND: [
          {
            OR: [
              { endedAt: { lt: anchor.endedAt } },
              { endedAt: anchor.endedAt, id: { lt: anchor.id } },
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
