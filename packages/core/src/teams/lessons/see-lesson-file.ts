import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { z } from "zod";
import { type PrivateFile, readPrivateFile } from "../../files/read-private-file";
import { defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { runOwnCapability } from "../access/run-own-capability";
import { getMyCompanies } from "../company/my-companies";
import { getEdition } from "../trainings/get-edition";

const MAX_PATH = 400;

async function findLessonIds(pathname: string): Promise<string[]> {
  const pictures = await db.query.mediaAssets.findMany({
    columns: {},
    where: { url: { like: `%/${escapeLike(pathname)}` } },
    with: {
      stepOptions: {
        columns: {},
        where: { step: { staged: false } },
        with: { step: { columns: { lessonId: true } } },
      },
      steps: { columns: { lessonId: true }, where: { staged: false } },
    },
  });

  return pictures.flatMap(({ stepOptions, steps }) => [
    ...steps.map(({ lessonId }) => lessonId),
    ...stepOptions.map(({ step }) => step.lessonId),
  ]);
}

/** As the lesson's own page decides it. A law's course is ours, so the company has no edition of it. */
async function isInTheirCourse(
  client: OwnDb,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<boolean> {
  // Any course that holds the lesson, wherever it was first written.
  const placed = await db
    .selectDistinct({ courseId: tables.courseChapters.courseId })
    .from(tables.courseChapters)
    .where(matching.courseChapters({ chapter: { lessons: { lessonId: { in: [...lessonIds] } } } }));

  const [editions, lawTrainings] = await Promise.all([
    client.query.teamsEditions.findMany({
      where: {
        courseId: { in: placed.map(({ courseId }) => courseId) },
        readyAt: { isNotNull: true },
      },
    }),
    client.query.teamsTrainings.findMany({ where: { cardId: { isNotNull: true } } }),
  ]);

  const opened = await Promise.all(
    [
      ...editions.map(({ language, trainingId }) => ({ language, trainingId })),
      ...lawTrainings.map(({ id }) => ({ language: null, trainingId: id })),
    ].map((asked) => getEdition({ ...asked, organizationId })),
  );

  return opened.some(
    (edition) => edition?.isReady && edition.lessons.some(({ id }) => lessonIds.includes(id)),
  );
}

const seeLessonFile = defineOwnRead({
  input: z.strictObject({ pathname: z.string().min(1).max(MAX_PATH) }),
  name: "seeLessonFile",
  output: z.object({ isTheirs: z.boolean() }),
  run: async ({ actor: { organizationId }, db: client }, { pathname }) => {
    const lessonIds = await findLessonIds(pathname);

    if (lessonIds.length === 0) {
      return { isTheirs: false };
    }

    const part = await client.query.teamsOwnParts.findFirst({
      where: { lessonId: { in: [...lessonIds] } },
    });

    return {
      isTheirs:
        part !== undefined || (await isInTheirCourse(client, { lessonIds, organizationId })),
    };
  },
});

/** A picture's address doesn't say which company it's of, so any they're in counts. */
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

  return isTheirs
    ? readPrivateFile({ file: asked.pathname, ifNoneMatch: asked.ifNoneMatch })
    : { status: "notFound" };
}
