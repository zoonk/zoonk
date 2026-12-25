import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { after } from "next/server";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { STUDY_SESSION_INCLUDE, type StudySessionRow } from "../_utils/study-session-access";
import { type Mission } from "../missions";
import {
  type BlockMissionResult,
  keepBlockMissionResult,
  readBlockMissionResult,
} from "./block-mission-result";
import {
  type MissionDocument,
  type MissionKind,
  type MissionPick,
  readMissionDocument,
} from "./catalog";
import { getDayMissions } from "./get-day-missions";

export type MissionCompletionSource = { id: string; kind: string };

const ACTIVITY_MISSIONS: Readonly<Record<string, MissionKind>> = {
  buddyQuestion: "askBuddy",
  conversation: "call",
  mistakePractice: "practiceMistakes",
  mockExam: "mock",
  pronunciationRound: "pronunciation",
};

function isCompletedBy({ kind, source }: { kind: MissionKind; source: MissionCompletionSource }) {
  return ACTIVITY_MISSIONS[source.kind] === kind;
}

type MissionSettlement = {
  /** What the finished block did to the missions (kept by its first finish); null without one. */
  blockResult: BlockMissionResult | null;
  missions: Mission[];
  newlyClaimed: MissionPick[];
  newlyDone: MissionPick[];
  session: StudySessionRow;
};

function getNewlyDone({
  document,
  missions,
}: {
  document: MissionDocument | null;
  missions: readonly Mission[];
}) {
  return (
    document?.picks.filter(
      (pick) =>
        (pick.done ?? 0) < pick.total &&
        missions.some((mission) => mission.kind === pick.kind && mission.status === "done"),
    ) ?? []
  );
}

/** A mission's progress and what finished it commit together, under the learner's lock. */
export async function settleMissions({
  blockId,
  revalidation = "now",
  sessionId,
  timeZone,
  trackAnalytics = true,
  userId,
  source,
}: {
  /**
   * The block whose finish this settles. Its first settlement settles the day and keeps what it did;
   * later ones (a retry, its owed follow-up) replay that, so they can't take a later finish's moment.
   */
  blockId?: string;
  revalidation?: "now" | "skip";
  /** The goal's record of the day the activity was finished on. */
  sessionId: string;
  timeZone?: string;
  trackAnalytics?: boolean;
  userId: string;
  source?: MissionCompletionSource;
}) {
  const settled: MissionSettlement = await writeLearnerChange({ userId }, async (tx) => {
    const session = foundRow(
      await tx.query.studySessions.findFirst({
        ...STUDY_SESSION_INCLUDE,
        where: { id: sessionId, userId },
      }),
    );

    const goal = timeZone && session.goal ? { ...session.goal, timezone: timeZone } : session.goal;

    const missions = await getDayMissions({ client: tx, session: { ...session, goal } });

    const kept = await readBlockMissionResult(tx, { blockId, userId });

    if (kept) {
      return unchanged({ blockResult: kept, missions, newlyClaimed: [], newlyDone: [], session });
    }

    const document = readMissionDocument(session.missions);
    const newlyDone = getNewlyDone({ document, missions });

    // Settling another activity can mark a mission done without owning this activity's credit.
    const claimed =
      document?.picks.filter(
        (pick) =>
          source !== undefined &&
          !pick.completedBy &&
          isCompletedBy({ kind: pick.kind, source }) &&
          ((pick.done ?? 0) >= pick.total || newlyDone.includes(pick)),
      ) ?? [];

    if (document && (newlyDone.length > 0 || claimed.length > 0)) {
      await tx
        .update(tables.studySessions)
        .set({
          missions: {
            ...document,
            picks: document.picks.map((pick) => {
              const done = newlyDone.includes(pick) ? { done: pick.total } : {};

              return claimed.includes(pick)
                ? { ...pick, ...done, completedBy: source }
                : { ...pick, ...done };
            }),
          },
        })
        .where(eq(tables.studySessions.id, session.id))
        .returning({ id: tables.studySessions.id })
        .then(foundRow);
    }

    const settlement = {
      blockResult: await keepBlockMissionResult(tx, { blockId, missions, newlyDone }),
      missions,
      newlyClaimed: claimed,
      newlyDone,
      session,
    };

    if (!blockId && newlyDone.length === 0 && claimed.length === 0) {
      return unchanged(settlement);
    }

    return settlement;
  });

  if (trackAnalytics && settled.newlyDone.length > 0) {
    after(() =>
      trackLearnerEvents({
        events: settled.newlyDone.map((pick) => ({
          name: "Mission Completed" as const,
          properties: { mission: pick.kind === "somethingNew" ? "new" : pick.kind },
        })),
        goalId: settled.session.goalId,
        userId,
      }),
    );
  }

  if (revalidation === "now" && (settled.newlyDone.length > 0 || settled.newlyClaimed.length > 0)) {
    revalidateCacheTags([getUserProgressCacheTag(userId)]);
  }

  return settled;
}
