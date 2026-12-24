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

/** The lessons a picture is in, with the course each belongs to. */
async function findLessons(pathname: string) {
  const pictures = await prisma.mediaAsset.findMany({
    select: {
      stepOptions: { select: { step: { select: { lessonId: true } } } },
      steps: { select: { lessonId: true } },
    },
    where: { url: { endsWith: `/${escapeLike(pathname)}` } },
  });

  const lessonIds = pictures.flatMap(({ stepOptions, steps }) => [
    ...steps.map(({ lessonId }) => lessonId),
    ...stepOptions.map(({ step }) => step.lessonId),
  ]);

  return prisma.lesson.findMany({
    select: { homeChapter: { select: { homeCourseId: true, id: true } }, id: true },
    where: { id: { in: lessonIds } },
  });
}

/** Whether one of these courses is what a law's training of theirs opens: it's ours, so the company has no row of it. */
async function isInLawCourse(
  db: OwnDb,
  { courseIds, organizationId }: { courseIds: readonly string[]; organizationId: string },
): Promise<boolean> {
  const trainings = await db.teamsTraining.findMany({ where: { cardId: { not: null } } });

  const editions = await Promise.all(
    trainings.map(({ id }) => getEdition({ language: null, organizationId, trainingId: id })),
  );

  return editions.some((edition) => edition && courseIds.includes(edition.courseId));
}

/** Whether a private picture is in a lesson this person can open here, or began. */
export const seeLessonFile = defineOwnRead({
  input: z.strictObject({ pathname: z.string().min(1).max(MAX_PATH) }),
  name: "seeLessonFile",
  output: z.object({ isTheirs: z.boolean() }),
  run: async ({ actor, db }, { pathname }) => {
    const lessons = await findLessons(pathname);

    if (lessons.length === 0) {
      return { isTheirs: false };
    }

    const courseIds = lessons.flatMap(({ homeChapter }) => homeChapter?.homeCourseId ?? []);

    const [part, editions] = await Promise.all([
      db.teamsOwnPart.findFirst({ where: { lessonId: { in: lessons.map(({ id }) => id) } } }),
      db.teamsEdition.findMany({ where: { courseId: { in: courseIds } } }),
    ]);

    // Only some of a course's chapters may be given.
    const isGiven = editions.some(({ chapterIds, courseId }) =>
      chapterIds.length === 0
        ? courseIds.includes(courseId)
        : lessons.some(({ homeChapter }) => homeChapter && chapterIds.includes(homeChapter.id)),
    );

    const { organizationId } = actor;

    return {
      isTheirs:
        part !== null || isGiven || (await isInLawCourse(db, { courseIds, organizationId })),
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
