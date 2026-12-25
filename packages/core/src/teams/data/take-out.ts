import "server-only";
import { prisma } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { type PeopleDb } from "../access/company-db";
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

/** The first the company had is 1, and none ever takes another's number, so every file it takes says the same. */
async function numberPolicies(db: {
  teamsText: Pick<PeopleDb["teamsText"], "findMany">;
}): Promise<ReadonlyMap<string, number>> {
  const texts = await db.teamsText.findMany({
    orderBy: [{ createdAt: "asc" }, { hash: "asc" }],
    select: { hash: true },
    where: { kind: "policy" },
  });

  return new Map(texts.map(({ hash }, index) => [hash, index + 1]));
}

/** One at a time, since each is as long as a handbook. `after` is the number of the one before. */
export const listSignedWords = defineTeamsRead({
  input: z.strictObject({ after: z.int().nonnegative().default(0) }),
  name: "listSignedWords",
  needs: "runs",
  output: z.object({
    next: z.int().positive().nullable(),
    text: z
      .object({
        language: z.string(),
        number: z.int().positive(),
        title: z.string().nullable(),
        words: z.string(),
      })
      .nullable(),
  }),
  reach: "company",
  run: async ({ db }, { after }) => {
    const numbers = await numberPolicies(db);
    const number = after + 1;
    const hash = [...numbers.keys()][after];
    const text = hash ? await db.teamsText.findFirst({ where: { hash } }) : null;
    return { next: number < numbers.size ? number : null, text: text && { ...text, number } };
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
        /** The number `listSignedWords` gives the words they signed. */
        signedText: z.int().positive().nullable(),
        title: z.string(),
      }),
    ),
  }),
  reach: "people",
  run: async ({ db, now }, { after }) => {
    const [company, { name }, numbers] = await Promise.all([
      db.teamsCompany.findFirstOrThrow(),
      db.organization.read(),
      numberPolicies(db),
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
      proofs: proofs.map((proof) => {
        const { policy } = signatureSchema.safeParse(proof.signature).data ?? {};

        return {
          ...toProofRecord(proof),
          drawing: policy?.drawing ?? null,
          isReplaced: proof.correctedBy.length > 0,
          personId: proof.personId,
          signedText: numbers.get(policy?.textHash ?? "") ?? null,
          title: proof.title,
        };
      }),
    };
  },
  tool: false,
});
