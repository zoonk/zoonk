import { eq, foundRow, tables, type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { type TeamsActor, holdsNeed } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { giveOut } from "../giving/give-out";
import { keepText } from "../work/texts";
import { finishWhoWaited } from "./finish-who-waited";
import { lockKeptTraining } from "./lock-training";
import { readPolicyDocument } from "./policy-document";

const MAX_WORDS = 300_000;

const FILE_ENDING = /\.(?:docx?|md|odt|pdf|pptx?|rtf|txt)$/iu;

type Writing = { actor: TeamsActor; db: CompanyDb; tx: TransactionClient };

/** The document's words as they are today: what somebody signs never changes with the file. */
async function keepPolicy(
  { actor: { organizationId }, db, tx }: Writing,
  documentId: string,
): Promise<{ policyDocumentId: string; policyHash: string; title: string }> {
  const found = await readPolicyDocument(tx, { documentId, organizationId });

  if (!found) {
    return notThere();
  }

  const { words } = found;
  const title = found.title.replace(FILE_ENDING, "");

  if (words === "") {
    return refuse("documentUnread");
  }

  if (words.length > MAX_WORDS) {
    return refuse("tooLong");
  }

  const { languages } = foundRow(
    await db.query.teamsCompanies.findFirst({ columns: { languages: true } }),
  );

  const policyHash = await keepText(db, {
    kind: "policy",
    language: languages[0] ?? "en",
    title,
    words,
  });

  return { policyDocumentId: documentId, policyHash, title };
}

/** What they signed before stays as it was. */
async function askAgain(
  { actor: { organizationId, personId, userId }, db, now, tx }: Writing & { now: Date },
  { trainingId, version }: { trainingId: string; version: number },
): Promise<void> {
  await db
    .update(tables.teamsTrainings)
    .set({ version })
    .where(eq(tables.teamsTrainings.id, trainingId));

  const { id: assignmentId } = foundRow(
    await db
      .insert(tables.teamsAssignments)
      .values({
        forEveryone: true,
        givenById: personId,
        kind: "training",
        newsVersion: version,
        trainingId,
        whoeverJoins: false,
      })
      .returning(),
  );

  await giveOut(tx, { assignmentId, now, organizationId, userId });
}

/**
 * Whoever hasn't finished signs the document as it is now, and whoever has keeps what they signed. When
 * there's nothing but the document, whoever signed the words before signs the new ones too.
 */
export const setCoursePolicy = defineTeamsChange({
  input: z.strictObject({ documentId: uuidSchema().nullable(), trainingId: uuidSchema() }),
  name: "setCoursePolicy",
  needs: "writes",
  output: z.object({ trainingId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { documentId, trainingId }) => {
    const { organizationId, userId } = actor;
    const training = await lockKeptTraining(tx, { organizationId, trainingId });

    const isAlone = training.editions.length === 0;

    // A law's course asks for its own policy in Required, and a document alone is nothing without its words.
    if (training.cardId || (isAlone && documentId !== training.policyDocumentId)) {
      return refuse("required");
    }

    const policy = documentId ? await keepPolicy({ actor, db, tx }, documentId) : null;
    const policyHash = policy?.policyHash ?? null;
    const isNew = policyHash !== training.policyHash;

    if (isAlone && isNew && !holdsNeed(actor, "runs") && training.keeperId !== actor.personId) {
      return refuse("keeperOnly");
    }

    await db
      .update(tables.teamsTrainings)
      .set({ policyDocumentId: documentId, policyHash })
      .where(eq(tables.teamsTrainings.id, trainingId));

    if (!policy && training.policyHash) {
      await finishWhoWaited(tx, { organizationId, userId });
    }

    if (isAlone && isNew) {
      await askAgain({ actor, db, now, tx }, { trainingId, version: training.version + 1 });
    }

    return {
      aboutId: trainingId,
      after: { document: policy?.title ?? null },
      before: { signed: training.policyHash !== null },
      output: { trainingId },
    };
  },
  tool: false,
});

/**
 * With no course around it, such as a handbook or a code of conduct. It's ready at once: whoever asks for it
 * picked the words themselves. Asked twice, there's one.
 */
export const askToSign = defineTeamsChange({
  input: z.strictObject({ documentId: uuidSchema() }),
  name: "askToSign",
  needs: "writes",
  output: z.object({ trainingId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db, tx }, { documentId }) => {
    const earlier = await db.query.teamsTrainings.findFirst({
      where: {
        cardId: { isNull: true },
        editions: false,
        policyDocumentId: documentId,
        state: "ready",
      },
    });

    if (earlier) {
      const { id: trainingId, title } = earlier;
      return { aboutId: trainingId, after: { title }, before: null, output: { trainingId } };
    }

    const { title, ...policy } = await keepPolicy({ actor, db, tx }, documentId);

    const { id: trainingId } = foundRow(
      await db
        .insert(tables.teamsTrainings)
        .values({ ...policy, keeperId: actor.personId, state: "ready", title })
        .returning(),
    );

    return { aboutId: trainingId, after: { title }, before: null, output: { trainingId } };
  },
  tool: false,
});
