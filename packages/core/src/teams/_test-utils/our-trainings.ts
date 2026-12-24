import { prisma } from "@zoonk/db";
import { findRequirement } from "../../requirements/requirements";
import { systemDb } from "../access/system-db";
import { keepOurTrainings } from "../required/keep-our-trainings";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";

/** Our course on each of these laws with every lesson written, so a company can be offered it. */
export async function writeOurTrainings(...cardIds: readonly string[]): Promise<void> {
  const cards = cardIds.map((id) => findRequirement(id)).filter((card) => card !== null);
  await keepOurTrainings({ cards });

  const { id } = await prisma.organization.findUniqueOrThrow({ where: { slug: ZOONK_TEAMS_SLUG } });

  const trainings = await systemDb(prisma, id).teamsTraining.findMany({
    include: { editions: true },
    where: { cardId: { in: [...cardIds] } },
  });

  const courseIds = trainings.flatMap(({ editions }) => editions.map(({ courseId }) => courseId));

  await prisma.lesson.updateMany({
    data: { contentStatus: "completed" },
    where: { homeChapter: { homeCourseId: { in: courseIds } } },
  });

  await keepOurTrainings({ cards });
}

/** Our course says something new, as when a law changed. */
export async function moveOurVersion(cardId: string): Promise<void> {
  const { id } = await prisma.organization.findUniqueOrThrow({ where: { slug: ZOONK_TEAMS_SLUG } });

  await systemDb(prisma, id).teamsTraining.updateMany({
    data: { version: { increment: 1 } },
    where: { cardId },
  });
}
