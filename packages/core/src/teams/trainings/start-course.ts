import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { createAnswerCourse } from "../../brands/problems/answer-course";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { type TeamsActor } from "../access/teams-actor";
import { refuse } from "../access/teams-answer";
import { findPayer, requestNaming } from "../writing/request-writing";
import { changeBrief, toBrief } from "./brief";
import { setCourseCountry } from "./course-country";
import { createTraining } from "./create-training";

const MAX_TITLE = 80;
const MAX_WORDS = 2000;
const MAX_COURSE_DOCUMENTS = 10;

const titleSchema = z.string().trim().min(1).max(MAX_TITLE);

async function pickLanguage(db: CompanyDb, language?: string): Promise<string> {
  const { languages } = foundRow(
    await db.query.teamsCompanies.findFirst({ columns: { languages: true } }),
  );

  return language ?? languages[0] ?? "en";
}

/** The company's own, still there. Anything else picked is somebody's forged id. */
async function checkDocuments(
  tx: TransactionClient,
  { documentIds, organizationId }: { documentIds: readonly string[]; organizationId: string },
): Promise<void> {
  const found = await tx.$count(
    tables.brandDocuments,
    matching.brandDocuments({
      archivedAt: { isNull: true },
      id: { in: [...documentIds] },
      organizationId,
    }),
  );

  if (found !== documentIds.length) {
    refuse("documentGone");
  }
}

type Started = { courseId: string; trainingId: string };

async function makeCourse(
  { db, tx }: { db: CompanyDb; tx: TransactionClient },
  {
    actor: { organizationId, personId },
    courseId,
    documentIds = [],
    language,
    title,
    words,
  }: {
    actor: TeamsActor;
    courseId: string;
    documentIds?: readonly string[];
    language: string;
    title: string;
    words: string;
  },
): Promise<Started> {
  await createAnswerCourse({
    asked: {
      language,
      need: { summary: words || title, title },
      organizationId,
      ownerId: null,
      products: [],
      provenance: null,
      teamId: organizationId,
    },
    target: { id: courseId, kind: "team" },
    tx,
  });

  await setCourseCountry({ db, tx }, { courseId, language });

  const made = await createTraining(tx, {
    course: { id: courseId },
    keeperId: personId,
    organizationId,
    title,
  });

  if (made.status !== "created") {
    throw new Error("A course just made for a company couldn't be given there.");
  }

  await changeBrief(tx, {
    change: () =>
      toBrief({
        documentIds: [...documentIds],
        owed: {
          check: null,
          reading: documentIds.length > 0 || words ? new Date().toISOString() : null,
        },
        words,
      }),
    organizationId,
    trainingId: made.trainingId,
  });

  return { courseId, trainingId: made.trainingId };
}

/** What the same press made the first time, so a second one never writes, or pays for, another course. */
async function findStarted(
  {
    actor: { organizationId },
    db,
    tx,
  }: { actor: TeamsActor; db: CompanyDb; tx: TransactionClient },
  courseId: string,
): Promise<Started | null> {
  await lockCourseHome({ homeId: organizationId, transaction: tx });
  const edition = await db.query.teamsEditions.findFirst({ where: { courseId } });
  return edition ? { courseId, trainingId: edition.trainingId } : null;
}

/** From the documents picked for it and no others. It names its lessons, and `writeCourse` has them written. */
export const startCourse = defineTeamsChange({
  input: z
    .strictObject({
      documentIds: z.array(uuidSchema()).max(MAX_COURSE_DOCUMENTS).default([]),
      language: z.enum(SUPPORTED_LOCALES).optional(),
      requestId: uuidSchema(),
      title: titleSchema,
      /** Empty when they only picked a file, which says enough. */
      words: z.string().trim().max(MAX_WORDS),
    })
    .refine(({ documentIds, words }) => words !== "" || documentIds.length > 0),
  name: "startCourse",
  needs: "writes",
  output: z.object({ trainingId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { language: asked, requestId, ...input }) => {
    const { organizationId, userId } = actor;
    const earlier = await findStarted({ actor, db, tx }, requestId);
    const after = { title: input.title, words: input.words };

    if (earlier) {
      const { trainingId } = earlier;
      return { aboutId: trainingId, after, before: null, output: { trainingId } };
    }

    const documentIds = [...new Set(input.documentIds)];
    await checkDocuments(tx, { documentIds, organizationId });
    const language = await pickLanguage(db, asked);

    const { courseId, trainingId } = await makeCourse(
      { db, tx },
      { ...input, actor, courseId: requestId, documentIds, language },
    );

    const payer = await findPayer(tx, { now, organizationId, trainingId });
    const named = await requestNaming(tx, { courseId, now, payer, trainingId, userId });

    if (named.status !== "owed") {
      return refuse(named.status);
    }

    return { aboutId: trainingId, after, before: null, output: { trainingId } };
  },
  tool: false,
});

export const startBlankCourse = defineTeamsChange({
  input: z.strictObject({
    language: z.enum(SUPPORTED_LOCALES).optional(),
    requestId: uuidSchema(),
    title: titleSchema,
  }),
  name: "startBlankCourse",
  needs: "writes",
  output: z.object({ trainingId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db, tx }, { language: asked, requestId, title }) => {
    const started =
      (await findStarted({ actor, db, tx }, requestId)) ??
      (await makeCourse(
        { db, tx },
        { actor, courseId: requestId, language: await pickLanguage(db, asked), title, words: "" },
      ));

    const { courseId, trainingId } = started;

    foundRow(
      await tx
        .update(tables.courses)
        .set({ outlineStatus: "completed" })
        .where(eq(tables.courses.id, courseId))
        .returning({ id: tables.courses.id }),
    );

    await tx
      .update(tables.chapters)
      .set({ outlineStatus: "completed" })
      .where(eq(tables.chapters.homeCourseId, courseId));

    return { aboutId: trainingId, after: { title }, before: null, output: { trainingId } };
  },
  tool: false,
});
