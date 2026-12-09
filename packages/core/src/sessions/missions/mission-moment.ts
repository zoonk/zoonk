import "server-only";
import { prisma } from "@zoonk/db";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { STUDY_SESSION_INCLUDE } from "../_utils/study-session-access";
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
  const session = await prisma.studySession.findFirst({
    include: STUDY_SESSION_INCLUDE,
    orderBy: [{ localDate: "desc" }, { createdAt: "desc" }],
    where: { missions: { array_contains: [{ completedBy: source }], path: ["picks"] }, userId },
  });

  const today = now && getActivityDay({ finishedAt: now, goal: session?.goal ?? null, timeZone });

  if (!session || (today && today.getTime() !== session.localDate.getTime())) {
    return null;
  }

  const document = readMissionDocument(session.missions);

  return {
    completed: (document?.picks ?? [])
      .filter((pick) => isSource(pick.completedBy, source))
      .map((pick) => pick.kind),
    fullMeal: { bonus: 0, paid: false },
    missions: await getDayMissions({ session, timeZone: session.goal?.timezone ?? timeZone }),
  };
}
