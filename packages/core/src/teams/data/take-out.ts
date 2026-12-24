import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { defineTeamsRead } from "../access/define-teams-capability";
import { toLessonWords } from "../lessons/_utils/lesson-words";
import { proofRecordSchema, toProofRecord } from "../proof/_utils/proof-record";
import { getCompanyDay, toIsoDay } from "../required/_utils/today";
import { drawingSchema, signatureSchema } from "../work/work-facts";

const PROOFS_AT_ONCE = 200;

const pageSchema = z.strictObject({ after: uuidSchema().optional() });

async function readLesson(lessonId: string): Promise<string[]> {
  const loaded = await getLoadedPlayableLesson(lessonId);
  return loaded?.result.status === "ready" ? [toLessonWords(loaded.result.lesson)] : [];
}

/** The company's own courses, one at a time, every lesson word for word. Zoonk's courses aren't in it. */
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
    const [course, following] = await prisma.course.findMany({
      include: {
        courseChapters: {
          include: { chapter: { include: { lessons: { orderBy: { position: "asc" } } } } },
          orderBy: [{ level: "asc" }, { position: "asc" }],
        },
      },
      orderBy: { id: "asc" },
      take: 2,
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

/**
 * Every proof there is, by name and person by person, corrected ones and whoever left included, since it all goes when the
 * company does.
 */
export const listEveryProof = defineTeamsRead({
  input: pageSchema,
  name: "listEveryProof",
  needs: "runs",
  output: z.object({
    company: z.string(),
    /** The day it is at the company. */
    madeOn: z.iso.date(),
    next: uuidSchema().nullable(),
    proofs: z.array(
      proofRecordSchema.extend({
        /** What they drew to sign, as the path of an SVG 360 wide and 120 tall. */
        drawing: drawingSchema.nullable(),
        /** Another record took its place. */
        isReplaced: z.boolean(),
        personId: uuidSchema(),
        title: z.string(),
      }),
    ),
  }),
  reach: "people",
  run: async ({ db, now }, { after }) => {
    const [company, { name }] = await Promise.all([
      db.teamsCompany.findFirstOrThrow(),
      db.organization.read(),
    ]);

    const found = await db.teamsProof.findMany({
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
