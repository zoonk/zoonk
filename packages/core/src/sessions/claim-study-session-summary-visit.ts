import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { loadVisiblePhaseBlocks } from "../checkpoints/_utils/phase-challenge-access";
import { getSession } from "../users/get-session";
import { isUnstudiedSkippedDay } from "./_utils/session-ledger";
import { type StudySessionSummaryVisitInput } from "./summary-visit-contract";

type SummaryVisitResult =
  | { first: boolean; status: "ready" }
  | { status: "notFound" | "summaryNotReady" | "unauthorized" };

async function claimStopVisit({
  sessionId,
  stopId,
  userId,
  visitId,
}: {
  sessionId: string;
  stopId: string | null;
  userId: string;
  visitId: string;
}): Promise<SummaryVisitResult> {
  if (!stopId) {
    return { status: "summaryNotReady" };
  }

  const where = {
    id: sessionId,
    status: { not: "completed" as const },
    summaryStopId: stopId,
    userId,
  };

  const { count } = await prisma.studySession.updateMany({
    data: { stopSummaryVisitId: visitId },
    where: { ...where, stopSummaryVisitId: null },
  });

  if (count > 0) {
    return { first: true, status: "ready" };
  }

  const stop = await prisma.studySession.findFirst({ select: { stopSummaryVisitId: true }, where });

  return stop
    ? { first: stop.stopSummaryVisitId === visitId, status: "ready" }
    : { status: "summaryNotReady" };
}

export async function claimStudySessionSummaryVisit({
  input: { kind, visitId },
  sessionId,
}: {
  input: StudySessionSummaryVisitInput;
  sessionId: string;
}): Promise<SummaryVisitResult> {
  const actor = await getSession();

  if (!actor) {
    return { status: "unauthorized" };
  }

  if (!isUuid(sessionId)) {
    return { status: "notFound" };
  }

  const userId = actor.user.id;

  const session = await prisma.studySession.findFirst({
    select: {
      blocks: { select: { kind: true, payload: true, status: true } },
      endedAt: true,
      goal: { select: { kind: true } },
      id: true,
      localDate: true,
      summaryStopId: true,
      userId: true,
    },
    where: { id: sessionId, userId },
  });

  if (!session) {
    return { status: "notFound" };
  }

  if (kind === "stopped" || (kind === undefined && session.summaryStopId)) {
    return claimStopVisit({ sessionId, stopId: session.summaryStopId, userId, visitId });
  }

  const visibleBlocks = session.endedAt ? session.blocks : await loadVisiblePhaseBlocks(session);

  const finished =
    session.endedAt !== null ||
    (visibleBlocks.length > 0 &&
      visibleBlocks.every((block) => block.status === "completed" || block.status === "skipped") &&
      !(await isUnstudiedSkippedDay(prisma, { ...session, visibleBlocks })));

  const userDate = { localDate: session.localDate, userId };
  const existing = await prisma.studySummaryVisit.findUnique({ where: { userDate } });

  if (existing?.visitId === visitId) {
    return { first: true, status: "ready" };
  }

  if (!finished) {
    return { status: "summaryNotReady" };
  }

  if (existing) {
    return { first: false, status: "ready" };
  }

  const { count } = await prisma.studySummaryVisit.createMany({
    data: { ...userDate, visitId },
    skipDuplicates: true,
  });

  if (count > 0) {
    return { first: true, status: "ready" };
  }

  const winner = await prisma.studySummaryVisit.findUnique({ where: { userDate } });
  return { first: winner?.visitId === visitId, status: "ready" };
}
