import "server-only";
import { and, jsonAt, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../../cache/tags";
import { getLearnerTimeZone } from "../../../learner/_utils/goal-time-zone";
import { type LearnerScope } from "../../../learner/_utils/learner-scope";
import { celebrateProgress } from "../../../milestones/celebrate-progress";
import { prefersGlasses } from "../../../milestones/load-ceremony";
import { toSiteResult } from "../../../sessions/_utils/site-results";
import { findWeekBeat } from "../../../sessions/_utils/week-beat";
import { withActivityMissionMoment } from "../../../sessions/missions/activity-mission-result";
import { settleLearnerMissions } from "../../../sessions/missions/settle-learner-missions";
import { settleMissions } from "../../../sessions/missions/settle-missions";
import { NOTHING_REACHED } from "../../../sessions/reached";
import { type ProgressChange } from "../../../stats/credit-activity";
import { openFinishDay } from "../../../stops/_utils/day-record";
import { type LanguageConversationCompletionInput } from "../conversation-contract";
import { findOwnedConversation } from "../get-language-conversation";
import { readCallEnding } from "./call-ending";
import { deliverConversationView } from "./conversation-access";

/** The call commits before mission or session rewards; retrying can repair those rewards. */
export async function finishConversationDay({
  conversationId,
  input,
  learner,
  progress = null,
}: {
  conversationId: string;
  input: LanguageConversationCompletionInput;
  learner: LearnerScope;
  progress?: { brainPower: ProgressChange; energy: ProgressChange } | null;
}) {
  const { userId } = learner;
  const finished = await findOwnedConversation({ conversationId, userId });

  if (!finished) {
    return { status: "notFound" as const };
  }

  const { studyBlockId } = finished.row;

  if (finished.row.status === "completed") {
    const timeZone = await getLearnerTimeZone({ timeZone: input.timeZone, userId });
    const source = { id: conversationId, kind: "conversation" };

    const block = studyBlockId
      ? await prisma.orm.public.StudySessionBlock.where({ id: studyBlockId })
          .where((row) => row.session.some({ userId }))
          .select("id", "sessionId")
          .first()
      : null;

    const callEvent = await prisma.orm.public.LearningEvent.where((row, tools) =>
      and(
        jsonAt(tools, row.contentIds, ["conversationId"]).eq(conversationId),
        row.userId.eq(userId),
      ),
    )
      .select("contentIds")
      .first();

    const celebration = await celebrateProgress({
      preferredGlasses: prefersGlasses(callEvent?.contentIds, "heart"),
      progress,
      settleDay: async () => {
        if (block) {
          const { id: blockId, sessionId } = block;
          const finishDayId = (await openFinishDay({ blockId, userId })) ?? sessionId;
          await settleMissions({ blockId, sessionId: finishDayId, source, userId });
        }

        await settleLearnerMissions({ source, timeZone, userId });
      },
      userId,
    });

    const [conversation, week] = await Promise.all([
      deliverConversationView({ owned: finished, userId }),
      findWeekBeat({ activityId: conversationId, userId }),
    ]);

    revalidateCacheTags([getUserProgressCacheTag(userId)]);

    return conversation
      ? withActivityMissionMoment({
          result: toSiteResult(learner, {
            ...celebration,
            ...readCallEnding(callEvent?.contentIds),
            conversation,
            status: "completed" as const,
            week,
          }),
          source,
          timeZone,
          userId,
        })
      : { status: "notFound" as const };
  }

  const conversation = await deliverConversationView({ owned: finished, userId });

  return conversation
    ? {
        ceremony: null,
        certificates: [],
        conversation,
        finishedBlock: null,
        missionMoment: null,
        onboardingMissions: null,
        reached: NOTHING_REACHED,
        stageWon: null,
        status: "completed" as const,
        week: null,
      }
    : { status: "notFound" as const };
}
