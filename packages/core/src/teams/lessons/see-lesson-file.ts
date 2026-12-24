import "server-only";
import { prisma } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { z } from "zod";
import { type PrivateFile, readPrivateFile } from "../../files/private-file";
import { defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { runOwnCapability } from "../access/run-own-capability";
import { getMyCompanies } from "../company/my-companies";
import { getEdition } from "../trainings/get-edition";

const MAX_PATH = 400;

/** The lessons that show a picture. One on a screen nobody published yet is in none. */
async function findLessonIds(pathname: string): Promise<string[]> {
  const pictures = await prisma.mediaAsset.findMany({
    select: {
      stepOptions: {
        select: { step: { select: { lessonId: true } } },
        where: { step: { staged: false } },
      },
      steps: { select: { lessonId: true }, where: { staged: false } },
    },
    where: { url: { endsWith: `/${escapeLike(pathname)}` } },
  });

  return pictures.flatMap(({ stepOptions, steps }) => [
    ...steps.map(({ lessonId }) => lessonId),
    ...stepOptions.map(({ step }) => step.lessonId),
  ]);
}

/**
 * Whether a course they can open holds one of these lessons, as the lesson's own page decides it. A law's course is
 * ours, so the company has no edition of it.
 */
async function isInTheirCourse(
  db: OwnDb,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<boolean> {
  // Any course that holds the lesson, wherever it was first written.
  const placed = await prisma.courseChapter.findMany({
    distinct: ["courseId"],
    select: { courseId: true },
    where: { chapter: { lessons: { some: { lessonId: { in: [...lessonIds] } } } } },
  });

  const [editions, lawTrainings] = await Promise.all([
    db.teamsEdition.findMany({
      where: { courseId: { in: placed.map(({ courseId }) => courseId) }, readyAt: { not: null } },
    }),
    db.teamsTraining.findMany({ where: { cardId: { not: null } } }),
  ]);

  const opened = await Promise.all(
    [
      ...editions.map(({ language, trainingId }) => ({ language, trainingId })),
      ...lawTrainings.map(({ id }) => ({ language: null, trainingId: id })),
    ].map((asked) => getEdition({ ...asked, organizationId })),
  );

  return opened.some((edition) => edition?.lessons.some(({ id }) => lessonIds.includes(id)));
}

/** Whether a private picture is in a lesson this person can open here, or began. */
export const seeLessonFile = defineOwnRead({
  input: z.strictObject({ pathname: z.string().min(1).max(MAX_PATH) }),
  name: "seeLessonFile",
  output: z.object({ isTheirs: z.boolean() }),
  run: async ({ actor: { organizationId }, db }, { pathname }) => {
    const lessonIds = await findLessonIds(pathname);

    if (lessonIds.length === 0) {
      return { isTheirs: false };
    }

    const part = await db.teamsOwnPart.findFirst({ where: { lessonId: { in: lessonIds } } });

    return {
      isTheirs: part !== null || (await isInTheirCourse(db, { lessonIds, organizationId })),
    };
  },
});

/** A picture of a lesson at any company they're in. Its address doesn't say which. */
export async function readLessonFile(asked: {
  ifNoneMatch: string | null;
  pathname: string;
}): Promise<PrivateFile> {
  const mine = await getMyCompanies();

  const answers = await Promise.all(
    (mine?.companies ?? []).map(({ address }) =>
      runOwnCapability({
        capability: seeLessonFile,
        company: address,
        sent: { pathname: asked.pathname },
      }),
    ),
  );

  const isTheirs = answers.some(
    (answer) => answer.status === "ready" && seeLessonFile.output.parse(answer.data).isTheirs,
  );

  return isTheirs ? readPrivateFile(asked) : { status: "notFound" };
}
