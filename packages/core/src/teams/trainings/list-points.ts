import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { isLawPoint } from "../required/_utils/law-lessons";
import { readBrief } from "./brief";

const pointSchema = z.object({
  document: z.string().nullable(),
  /** The document it's a page of, to open it there. Null once it was taken out. */
  documentId: uuidSchema().nullable(),
  /** What the page said before it changed. */
  earlierWords: z.string().nullable(),
  id: uuidSchema(),
  /** It's about something else than the course, as far as our reading can tell. */
  isAside: z.boolean(),
  /** A law asks for it, and no document says it. */
  isLaw: z.boolean(),
  lesson: z.object({ id: uuidSchema(), title: z.string() }).nullable(),
  page: z.int().nullable(),
  /** Who left it out or said where it is. Null while only our reading placed it. */
  settledBy: z.string().nullable(),
  state: z.enum(["companyPart", "leftOut", "open", "practiced", "taught"]),
  why: z.string().nullable(),
  /** Exactly as the document says it. */
  words: z.string(),
});

/** Every rule a course's documents hold and what became of each, the open ones first. */
export const listPoints = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "listPoints",
  needs: "writes",
  output: z.object({ points: z.array(pointSchema), title: z.string(), trainingId: uuidSchema() }),
  reach: "company",
  run: async ({ actor: { organizationId, seesNames }, db }, { trainingId }) => {
    const [training, points] = await Promise.all([
      db.teamsTraining.findFirst({ where: { id: trainingId } }),
      db.teamsPoint.findMany({
        include: { settledBy: { select: { id: true, name: true } } },
        orderBy: [{ sourceId: "asc" }, { page: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        where: { trainingId },
      }),
    ]);

    if (!training) {
      return notThere();
    }

    const [sources, lessons] = await Promise.all([
      prisma.source.findMany({
        select: {
          brandDocuments: {
            select: { documentId: true },
            where: { document: { archivedAt: null, organizationId } },
          },
          id: true,
          title: true,
        },
        where: { id: { in: points.flatMap(({ sourceId }) => sourceId ?? []) } },
      }),
      prisma.lesson.findMany({
        select: { id: true, title: true },
        where: { id: { in: points.flatMap(({ lessonId }) => lessonId ?? []) } },
      }),
    ]);

    const sourceOf = new Map(sources.map((source) => [source.id, source]));
    const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
    const aside = new Set(readBrief(training.brief).aside);

    const shown = points.map(
      ({ earlierWords, id, key, lessonId, page, settledBy, sourceId, state, why, words }) => ({
        document: sourceOf.get(sourceId ?? "")?.title ?? null,
        documentId: sourceOf.get(sourceId ?? "")?.brandDocuments[0]?.documentId ?? null,
        earlierWords,
        id,
        isAside: aside.has(key),
        isLaw: isLawPoint({ key }),
        lesson: byId.get(lessonId ?? "") ?? null,
        page,
        settledBy: seesNames ? (settledBy?.name ?? null) : null,
        state,
        why,
        words,
      }),
    );

    return {
      points: [
        ...shown.filter(({ state }) => state === "open"),
        ...shown.filter(({ state }) => state !== "open"),
      ],
      title: training.title,
      trainingId,
    };
  },
  tool: true,
});
