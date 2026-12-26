import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { isLawPoint } from "../required/_utils/law-lessons";
import { isUnchecked, readBrief } from "./brief";
import { EDITIONS_IN_ORDER, POINTS_IN_ORDER } from "./in-order";

const pointSchema = z.object({
  document: z.string().nullable(),
  documentId: uuidSchema().nullable(),
  earlierWords: z.string().nullable(),
  id: uuidSchema(),
  isAside: z.boolean(),
  isLaw: z.boolean(),
  lesson: z.object({ id: uuidSchema(), title: z.string() }).nullable(),
  page: z.int().nullable(),
  settledBy: z.string().nullable(),
  state: z.enum(["companyPart", "leftOut", "open", "practiced", "taught"]),
  why: z.string().nullable(),
  words: z.string(),
});

export const listPoints = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "listPoints",
  needs: "writes",
  output: z.object({
    isUnchecked: z.boolean(),
    points: z.array(pointSchema),
    title: z.string(),
    trainingId: uuidSchema(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId, seesNames }, db: client }, { trainingId }) => {
    // copied-on-purpose: each page reads only the points it shows.
    const [training, points] = await Promise.all([
      client.query.teamsTrainings.findFirst({
        where: { id: trainingId },
        with: { editions: { ...EDITIONS_IN_ORDER, limit: 1 } },
      }),
      client.query.teamsPoints.findMany({
        orderBy: POINTS_IN_ORDER,
        where: { trainingId },
        with: { settledBy: { columns: { id: true, name: true } } },
      }),
    ]);

    if (!training) {
      return notThere();
    }

    const [sources, lessons] = await Promise.all([
      db.query.sources.findMany({
        columns: { id: true, title: true },
        where: { id: { in: points.flatMap(({ sourceId }) => sourceId ?? []) } },
        with: {
          brandDocuments: {
            columns: { documentId: true },
            orderBy: { documentId: "asc" },
            where: { document: { archivedAt: { isNull: true }, organizationId } },
          },
        },
      }),
      db.query.lessons.findMany({
        columns: { id: true, title: true },
        where: { id: { in: points.flatMap(({ lessonId }) => lessonId ?? []) } },
      }),
    ]);

    const sourceOf = new Map(sources.map((source) => [source.id, source]));
    const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
    const brief = readBrief(training.brief);
    const aside = new Set(brief.aside);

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
      isUnchecked: training.editions.some(({ courseId }) => isUnchecked(brief, courseId)),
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
