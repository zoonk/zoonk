import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { normalizeString } from "@zoonk/utils/string";
import { createSkill } from "../skills/create-skill";
import { createLibraryLesson } from "./create-library-lesson";

const LESSON_MINUTES = 10;

type FileText = { language: string; organizationId: string; text: string; title: string };

type Topic = { canDo: string; title: string };

/** A teacher picked it, and its writer says who wrote it. */
const toPending = () => ({
  generatedAt: new Date(),
  model: "pending",
  promptVersion: "pending",
  runId: "pending",
});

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

/** Internal: a lesson of `keepFileLessons`, for whoever writes it. Null when it's gone. */
export async function readFileLesson(lessonId: string) {
  const lesson = await prisma.lesson.findUnique({
    select: { contentStatus: true, language: true, stage: true },
    where: { id: lessonId },
  });

  return (
    lesson && {
      isReady: lesson.contentStatus === "completed",
      language: lesson.language,
      stage: lesson.stage,
    }
  );
}

/** What a topic teaches, private like its lesson: its questions and what students show of it need a skill. */
async function keepSkill({
  language,
  organizationId,
  sourceId,
  topic: { canDo, title },
}: Pick<FileText, "language" | "organizationId"> & { sourceId: string; topic: Topic }) {
  const { skill } = await createSkill({
    description: canDo || title,
    example: null,
    identityKey: scopeIdentityKey({
      key: `file-skill:${sourceId}:${normalizeString(title)}`,
      ownerId: organizationId,
    }),
    language,
    level: "beginner",
    name: title,
    ownerId: null,
    provenance: toPending(),
    targetLanguage: null,
    teamId: organizationId,
  });

  return skill.id;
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
}: FileText & { stage: ContentStage | null; topics: readonly Topic[] }): Promise<string[]> {
  const sourceId = await keepText(file);

  const lessons = await Promise.all(
    topics.map(async ({ canDo, title }) =>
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
        provenance: toPending(),
        skillIds: [await keepSkill({ ...file, sourceId, topic: { canDo, title } })],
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
