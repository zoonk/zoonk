import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getSession } from "../users/get-session";
import { isUnstudiedSkippedDay } from "./_utils/session-ledger";
import { type StudySessionSummaryVisitInput } from "./summary-visit-contract";

export async function claimStudySessionSummaryVisit({
  input: { visitId },
  sessionId,
}: {
  input: StudySessionSummaryVisitInput;
  sessionId: string;
}): Promise<
  { first: boolean; status: "ready" } | { status: "notFound" | "summaryNotReady" | "unauthorized" }
> {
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
      blocks: { select: { payload: true, status: true } },
      endedAt: true,
      id: true,
      localDate: true,
      stoppedAt: true,
      userId: true,
    },
    where: { id: sessionId, userId },
  });

  if (!session) {
    return { status: "notFound" };
  }

  const userDate = { localDate: session.localDate, userId };

  const eligible =
    session.endedAt !== null ||
    session.stoppedAt !== null ||
    (session.blocks.length > 0 &&
      session.blocks.every((block) => block.status === "completed" || block.status === "skipped") &&
      !(await isUnstudiedSkippedDay(prisma, session)));

  const existing = await prisma.studySummaryVisit.findUnique({ where: { userDate } });

  if (existing?.visitId === visitId) {
    return { first: true, status: "ready" };
  }

  if (!eligible) {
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
