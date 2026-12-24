import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { normalizeString } from "@zoonk/utils/string";
import { createLibraryLesson } from "./create-library-lesson";

const LESSON_MINUTES = 10;

type FileText = { language: string; organizationId: string; text: string; title: string };

async function keepText({ language, organizationId, text, title }: FileText): Promise<string> {
  const contentHash = createHash("sha256").update(text).digest("hex");
  const identityKey = `organization-file:${organizationId}:${contentHash}`;

  const { id } = await prisma.source.upsert({
    create: {
      contentHash,
      extractedText: text,
      fetchedAt: new Date(),
      identityKey,
      kind: "upload",
      language,
      mimeType: "text/plain",
      organizationId,
      title,
      visibility: "private",
    },
    select: { id: true },
    update: {},
    where: { languageIdentity: { identityKey, language } },
  });

  return id;
}

/**
 * Internal: whoever calls it checked that this person may add to this organization's lessons. One lesson
 * for each topic of a file, private to the organization and taught from the file alone. The same file asked
 * for again gives the same lessons, in the order of its topics.
 */
export async function keepFileLessons({
  stage,
  topics,
  ...file
}: FileText & {
  stage: ContentStage | null;
  topics: readonly { canDo: string; title: string }[];
}): Promise<string[]> {
  const sourceId = await keepText(file);

  const lessons = await Promise.all(
    topics.map(({ canDo, title }) =>
      createLibraryLesson({
        canDo: canDo || null,
        contentOwner: { organizationId: file.organizationId, teamOnly: true },
        description: canDo || title,
        estimatedMinutes: LESSON_MINUTES,
        homeChapterId: null,
        identityKey: `file-lesson:${sourceId}:${normalizeString(title)}`,
        language: file.language,
        level: "beginner",
        ownerId: null,
        provenance: {
          generatedAt: new Date(),
          model: "pending",
          promptVersion: "pending",
          runId: "pending",
        },
        skillIds: [],
        stage: stage ?? undefined,
        targetLanguage: null,
        title,
      }),
    ),
  );

  const lessonIds = lessons.map(({ lesson }) => lesson.id);

  await prisma.lessonSource.createMany({
    data: lessonIds.map((lessonId) => ({ articles: [], lessonId, sourceId })),
    skipDuplicates: true,
  });

  return lessonIds;
}
