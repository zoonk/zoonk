import "server-only";
import { jsonAt, prisma } from "@zoonk/db";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { studyGoalAt } from "../../learner/_utils/goal-time-zone";
import { withBlocksAndGoal } from "../_utils/study-session-access";
import { type MissionMomentView } from "../completion-contract";
import { readMissionDocument } from "./catalog";
import { getDayMissions } from "./get-day-missions";
import { type MissionCompletionSource } from "./settle-missions";

function isSource(
  value: { id: string; kind: string } | undefined,
  source: MissionCompletionSource,
) {
  return value?.id === source.id && value.kind === source.kind;
}

/** Replays persisted off-session mission credit; returns null without credit or when now is outside the learner's day. */
export async function loadMissionMoment({
  now,
  source,
  timeZone,
  userId,
}: {
  now?: Date;
  source: MissionCompletionSource;
  timeZone: string;
  userId: string;
}): Promise<MissionMomentView | null> {
  const session = await prisma.orm.public.StudySession.where({ userId })
    .where((row, tools) =>
      jsonAt(tools, row.missions, ["picks"]).contains([{ completedBy: source }]),
    )
    .orderBy([(row) => row.localDate.desc(), (row) => row.createdAt.desc()])
    .with(withBlocksAndGoal)
    .first();

  if (!session) {
    return null;
  }

  const goal =
    session.goal && (await studyGoalAt({ goal: session.goal, now: now ?? new Date(), timeZone }));

  const today = now && getActivityDay({ finishedAt: now, goal, timeZone });

  if (today && today.getTime() !== session.localDate.getTime()) {
    return null;
  }

  const document = readMissionDocument(session.missions);

  return {
    completed: (document?.picks ?? [])
      .filter((pick) => isSource(pick.completedBy, source))
      .map((pick) => pick.kind),
    missions: await getDayMissions({ session: { ...session, goal } }),
  };
}
