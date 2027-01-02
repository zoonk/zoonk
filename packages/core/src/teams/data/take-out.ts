import "server-only";
import { type Filter, type TeamsProof, asc, db, foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { defineTeamsRead } from "../access/define-teams-capability";
import { type Reads } from "../access/open-door";
import { toLessonWords } from "../lessons/_utils/lesson-words";
import { findEveryRow } from "../people/_utils/every-row";
import { proofRecordSchema, toProofRecord } from "../proof/_utils/proof-record";
import { getCompanyDay } from "../required/_utils/today";
import { readKeptLaw } from "../work/_utils/kept-law";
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
      limit: 2,
      orderBy: { id: "asc" },
      where: { organizationId, ...(after && { id: { gt: after } }) },
      with: {
        courseChapters: {
          orderBy: (row) => [asc(row.level), asc(row.position)],
          with: { chapter: { with: { lessons: { orderBy: { position: "asc" } } } } },
        },
      },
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

function comesAfter({
  doneOn,
  id,
  personId,
  personName,
}: Pick<TeamsProof, "doneOn" | "id" | "personId" | "personName">): Filter<"teamsProofs"> {
  return {
    OR: [
      { personName: { gt: personName } },
      { personId: { gt: personId }, personName },
      { doneOn: { gt: doneOn }, personId, personName },
      { doneOn: { eq: doneOn }, id: { gt: id }, personId, personName },
    ],
  };
}

/** The first the company had is 1, and none ever takes another's number, so every file it takes says the same. */
async function numberPolicies(client: Reads<"teamsTexts">): Promise<ReadonlyMap<string, number>> {
  const texts = await client.query.teamsTexts.findMany({
    columns: { hash: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.hash)],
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
  run: async ({ db: client }, { after }) => {
    const numbers = await numberPolicies(client);
    const number = after + 1;
    const hash = [...numbers.keys()][after];
    const text = hash ? await client.query.teamsTexts.findFirst({ where: { hash } }) : null;
    return { next: number < numbers.size ? number : null, text: text ? { ...text, number } : null };
  },
  tool: false,
});

/** Of each law as it was kept with a proof, by its hash. */
async function readLawNames(
  client: Reads<"teamsTexts">,
  proofs: readonly Pick<TeamsProof, "cardHash">[],
): Promise<ReadonlyMap<string, string | null>> {
  const texts = await client.query.teamsTexts.findMany({
    columns: { hash: true, words: true },
    where: { hash: { in: [...new Set(proofs.flatMap(({ cardHash }) => cardHash ?? []))] } },
  });

  return new Map(texts.map(({ hash, words }) => [hash, readKeptLaw(words)?.law?.name ?? null]));
}

/** Corrected ones and whoever left included, since it all goes when the company does. `personId`: one person's alone. */
export const listEveryProof = defineTeamsRead({
  input: pageSchema.extend({ personId: uuidSchema().optional() }),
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
        /** As we knew the day it was made: the last day its law may ask for it. */
        keepUntil: z.iso.date().nullable(),
        /** The law it was for, by the name its own page has there. */
        law: z.string().nullable(),
        personId: uuidSchema(),
        /** The number `listSignedWords` gives the words they signed. */
        signedText: z.int().positive().nullable(),
        title: z.string(),
      }),
    ),
  }),
  reach: "people",
  run: async ({ db: client, now }, { after, personId }) => {
    const [company, { name }, numbers, personIds] = await Promise.all([
      client.query.teamsCompanies.findFirst().then(foundRow),
      client.organization.read(),
      numberPolicies(client),
      personId ? findEveryRow(client, [personId]) : null,
    ]);

    const last = after
      ? foundRow(await client.query.teamsProofs.findFirst({ where: { id: after } }))
      : null;

    const found = await client.query.teamsProofs.findMany({
      limit: PROOFS_AT_ONCE + 1,
      orderBy: (row) => [asc(row.personName), asc(row.personId), asc(row.doneOn), asc(row.id)],
      where: {
        AND: [last ? comesAfter(last) : {}, personIds ? { personId: { in: personIds } } : {}],
      },
      with: { correctedBy: { columns: { id: true } } },
    });

    const proofs = found.slice(0, PROOFS_AT_ONCE);
    const lawOf = await readLawNames(client, proofs);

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
          keepUntil: proof.keepUntil && toIsoDay(proof.keepUntil),
          law: lawOf.get(proof.cardHash ?? "") ?? null,
          personId: proof.personId,
          signedText: numbers.get(policy?.textHash ?? "") ?? null,
          title: proof.title,
        };
      }),
    };
  },
  tool: false,
});
