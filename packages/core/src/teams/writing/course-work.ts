import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import {
  type Brief,
  TEST_WORK,
  changeBrief,
  isGoing,
  listGoing,
  readBrief,
} from "../trainings/brief";
import { findWhatsLeft } from "../trainings/whats-left";

type Course = { courseId: string; organizationId: string };

/** `by` is the ask, whose own run ends it. */
type Work = Course & { by: string; isTest?: boolean };

function findEdition(tx: TransactionClient, { courseId, organizationId }: Course) {
  return systemDb(tx, organizationId).teamsEdition.findFirst({
    include: {
      training: {
        select: {
          brief: true,
          editions: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { courseId: true } },
        },
      },
    },
    where: { courseId },
  });
}

/** Whoever asked, its money is set aside already. The caller holds the training's lock. */
export async function isAtWork(tx: TransactionClient, course: Course): Promise<boolean> {
  const edition = await findEdition(tx, course);
  return edition !== null && isGoing(readBrief(edition.training.brief), course.courseId);
}

/** In the write that asks, so it shows from the press on. */
export async function openWork(
  tx: TransactionClient,
  { by, courseId, isTest = false, organizationId }: Work,
): Promise<void> {
  const edition = await findEdition(tx, { courseId, organizationId });

  if (!edition) {
    return;
  }

  const since = new Date().toISOString();
  // Another language is held to what the first one says, and a question teaches no rule.
  const changesLessons = !isTest && edition.training.editions[0]?.courseId === courseId;

  await changeBrief(tx, {
    change: ({ going, owed }) => ({
      going: [...going, { by, since, work: isTest ? TEST_WORK : courseId }],
      owed: changesLessons ? { ...owed, check: since } : owed,
    }),
    organizationId,
    trainingId: edition.trainingId,
  });
}

/** Internal workflow bridge, whichever way its run ended. */
export async function closeWork({ by, courseId, organizationId }: Omit<Work, "isTest">) {
  await prisma.$transaction(async (tx) => {
    const edition = await findEdition(tx, { courseId, organizationId });

    if (edition) {
      await changeBrief(tx, {
        change: ({ going }) => ({ going: going.filter((ask) => ask.by !== by) }),
        organizationId,
        trainingId: edition.trainingId,
      });
    }
  });
}

/**
 * Internal workflow bridge: what a course still has to be looked at for. Nothing while a lesson isn't there or
 * somebody else works on it: the last of them to end looks once, for all of them.
 */
export async function findOwedLook({
  by,
  trainingId,
  ...course
}: Course & { by: string; trainingId: string }): Promise<Record<keyof Brief["owed"], boolean>> {
  const { courseId, organizationId } = course;
  const edition = await findEdition(prisma, course);
  const left = await findWhatsLeft(prisma, { organizationId, trainingId });
  const brief = readBrief(edition?.training.brief);

  const mayLook =
    left !== null &&
    !left.isEmpty &&
    left.unwritten.length === 0 &&
    left.waitingToWrite === 0 &&
    listGoing(brief, courseId).every((ask) => ask.by === by);

  return {
    check: mayLook && brief.owed.check !== null,
    reading: mayLook && brief.owed.reading !== null,
  };
}
