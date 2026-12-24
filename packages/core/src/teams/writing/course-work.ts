import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { type Brief, TEST_WORK, changeBrief, isGoing, readBrief } from "../trainings/brief";

type Course = { courseId: string; organizationId: string };

type Work = Course & {
  /** The ask. A later one takes its place, so only the last one's run says it's over. */
  by: string;
  isTest?: boolean;
};

/** Whoever asked, its money is set aside already. The caller holds the training's lock. */
export async function isAtWork(
  tx: TransactionClient,
  { courseId, organizationId }: Course,
): Promise<boolean> {
  const edition = await systemDb(tx, organizationId).teamsEdition.findFirst({
    include: { training: { select: { brief: true } } },
    where: { courseId },
  });

  return edition !== null && isGoing(readBrief(edition.training.brief), courseId);
}

async function changeGoing(
  tx: TransactionClient,
  { courseId, organizationId }: Course,
  change: (going: Brief["going"]) => Brief["going"],
): Promise<void> {
  const edition = await systemDb(tx, organizationId).teamsEdition.findFirst({
    where: { courseId },
  });

  if (edition) {
    const { trainingId } = edition;

    await changeBrief(tx, {
      change: ({ going }) => ({ going: change(going) }),
      organizationId,
      trainingId,
    });
  }
}

/** In the write that asks, so it shows from the press on. */
export function openWork(
  tx: TransactionClient,
  { by, courseId, isTest = false, organizationId }: Work,
): Promise<void> {
  return changeGoing(tx, { courseId, organizationId }, (going) => ({
    ...going,
    [isTest ? TEST_WORK : courseId]: { by, since: new Date().toISOString() },
  }));
}

/** Internal workflow bridge, whichever way its run ended. */
export async function closeWork({ by, courseId, organizationId }: Omit<Work, "isTest">) {
  await prisma.$transaction((tx) =>
    changeGoing(tx, { courseId, organizationId }, (going) =>
      Object.fromEntries(Object.entries(going).filter(([, ask]) => ask.by !== by)),
    ),
  );
}
