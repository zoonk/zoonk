import "server-only";
import { and, jsonAt, prisma } from "@zoonk/db";
import { io } from "next/cache";
import { type WeekBeat, findWeekBeat } from "../../../sessions/_utils/week-beat";
import { type MissionMomentView } from "../../../sessions/completion-contract";
import { joinMissionMoments } from "../../../sessions/missions/join-mission-moments";
import { loadMissionMoment } from "../../../sessions/missions/mission-moment";
import { type MockSitting } from "./owned-mock";

export async function loadMockMissionMoment({
  mock,
  timeZone,
}: {
  mock: MockSitting | null;
  timeZone: string;
}): Promise<MissionMomentView | null> {
  if (mock?.status !== "finished") {
    return null;
  }

  const sectionIds = mock.conditions.sections.flatMap((section) => section.speakingSectionId ?? []);

  const calls =
    sectionIds.length > 0
      ? await prisma.orm.public.LanguageConversation.where((row) =>
          and(row.sectionId.in(sectionIds), row.status.eq("completed"), row.userId.eq(mock.userId)),
        )
          .orderBy((row) => row.endedAt.asc())
          .select("id")
          .all()
      : [];

  const sources = [
    ...calls.map((call) => ({ id: call.id, kind: "conversation" })),
    { id: mock.id, kind: "mockExam" },
  ];

  await io();
  const now = new Date();

  const moments = await Promise.all(
    sources.map((source) => loadMissionMoment({ now, source, timeZone, userId: mock.userId })),
  );

  return joinMissionMoments(moments);
}

/**
 * The week's rings for a finished mock that made its day studied, since its result has a page of
 * its own instead of a story. A sitting in a study block keeps its finish under the block; one
 * started on its own keeps it under the sitting.
 */
export async function loadMockWeek(mock: MockSitting | null): Promise<WeekBeat | null> {
  if (mock?.status !== "finished") {
    return null;
  }

  const { blockId } = mock;

  const finish = blockId
    ? null
    : await prisma.orm.public.LearningEvent.where((row, tools) =>
        and(
          jsonAt(tools, row.contentIds, ["mockExamId"]).eq(mock.id),
          row.kind.eq("mock"),
          row.userId.eq(mock.userId),
        ),
      )
        .select("id")
        .first();

  const activityId = blockId ?? finish?.id;

  return activityId ? findWeekBeat({ activityId, userId: mock.userId }) : null;
}
