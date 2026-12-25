import "server-only";
import { asc, db, foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { defineTeamsRead } from "../access/define-teams-capability";
import { toLessonWords } from "../lessons/_utils/lesson-words";
import { proofRecordSchema, toProofRecord } from "../proof/_utils/proof-record";
import { getCompanyDay } from "../required/_utils/today";
import { drawingSchema, signatureSchema } from "../work/work-facts";

const PROOFS_AT_ONCE = 200;

const pageSchema = z.strictObject({ after: uuidSchema().optional() });

async function readLesson(lessonId: string): Promise<string[]> {
  const loaded = await getLoadedPlayableLesson(lessonId);
  return loaded?.result.status === "ready" ? [toLessonWords(loaded.result.lesson)] : [];
}

export const listCourseWords = defineTeamsRead({
  input: pageSchema,
  name: "listCourseWords",
  needs: "runs",
  output: z.object({
    course: z.object({ lessons: z.array(z.string()), title: z.string() }).nullable(),
    next: uuidSchema().nullable(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId } }, { after }) => {
    const [course, following] = await db.query.courses.findMany({
      with: {
        courseChapters: {
          with: { chapter: { with: { lessons: { orderBy: { position: "asc" } } } } },
          orderBy: (row) => [asc(row.level), asc(row.position)],
        },
      },
      orderBy: { id: "asc" },
      limit: 2,
      where: { organizationId, ...(after && { id: { gt: after } }) },
    });

    if (!course) {
      return { course: null, next: null };
    }

    const lessons = await Promise.all(
      course.courseChapters.flatMap(({ chapter }) =>
        chapter.lessons.map(({ lessonId }) => readLesson(lessonId)),
      ),
    );

    return {
      course: { lessons: lessons.flat(), title: course.title },
      next: following ? course.id : null,
    };
  },
  tool: false,
});

/** Corrected ones and whoever left included, since it all goes when the company does. */
export const listEveryProof = defineTeamsRead({
  input: pageSchema,
  name: "listEveryProof",
  needs: "runs",
  output: z.object({
    company: z.string(),
    madeOn: z.iso.date(),
    next: uuidSchema().nullable(),
    proofs: z.array(
      proofRecordSchema.extend({
        /** As the path of an SVG 360 wide and 120 tall. */
        drawing: drawingSchema.nullable(),
        isReplaced: z.boolean(),
        personId: uuidSchema(),
        title: z.string(),
      }),
    ),
  }),
  reach: "people",
  run: async ({ db: client, now }, { after }) => {
    const [company, { name }] = await Promise.all([
      client.query.teamsCompanies.findFirst().then(foundRow),
      client.organization.read(),
    ]);

    const found = await client.teamsProof.findMany({
      include: { correctedBy: { select: { id: true } } },
      orderBy: [{ personName: "asc" }, { personId: "asc" }, { doneOn: "asc" }, { id: "asc" }],
      take: PROOFS_AT_ONCE + 1,
      ...(after && { cursor: { id: after }, skip: 1 }),
    });

    const proofs = found.slice(0, PROOFS_AT_ONCE);

    return {
      company: name,
      madeOn: toIsoDay(getCompanyDay(company, now)),
      next: found.length > PROOFS_AT_ONCE ? (proofs.at(-1)?.id ?? null) : null,
      proofs: proofs.map((proof) => ({
        ...toProofRecord(proof),
        drawing: signatureSchema.safeParse(proof.signature).data?.policy?.drawing ?? null,
        isReplaced: proof.correctedBy.length > 0,
        personId: proof.personId,
        title: proof.title,
      })),
    };
  },
  tool: false,
});
