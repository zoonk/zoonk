import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { type SystemDb } from "../access/system-db";
import { sheetOf } from "./files-of";
import { type Persona } from "./teams-world";

const OUTSIDE: ReadonlySet<string> = new Set(["former", "waiting"] satisfies Persona[]);

type Given = {
  db: SystemDb;
  hasPolicy: boolean;
  organizationId: string;
  people: Record<Persona, { id: string }>;
  refunds: { trainingId: string; workOf: (persona: Persona) => string };
};

async function addProofs({ db, organizationId, people: { carla, noah } }: Given) {
  const record = {
    doneOn: new Date("2026-03-20"),
    personId: noah.id,
    personName: "Noah Fischer",
    source: "inPerson" as const,
    taughtBy: "Sam Okafor",
    title: "First aid",
  };

  const proof = foundRow(
    await db
      .insert(tables.teamsProofs)
      .values({
        ...record,
        code: randomUUID(),
        fileUrl: sheetOf(organizationId),
        taughtBy: "S. Okafor",
      })
      .returning(),
  );

  await db
    .insert(tables.teamsProofs)
    .values({ ...record, code: randomUUID(), correctsId: proof.id, why: "The whole name" });

  const warehouse = foundRow(
    await db
      .insert(tables.teamsProofs)
      .values({
        ...record,
        code: randomUUID(),
        fileUrl: sheetOf(organizationId),
        personId: carla.id,
        personName: "Carla Mendes",
      })
      .returning(),
  );

  const pastList = foundRow(
    await db
      .insert(tables.teamsImports)
      .values({
        appliedAt: new Date(),
        fileName: "2025.csv",
        kind: "proofs",
        rows: { kind: "list", lines: [], unread: [] },
      })
      .returning(),
  );

  const send = (name: string) =>
    db
      .insert(tables.teamsImports)
      .values({
        kind: "proofs",
        rows: {
          file: `https://files.private.blob.vercel-storage.com/teams-people/${organizationId}-${noah.id}/${name}.jpg`,
          kind: "certificate",
          personId: noah.id,
          said: { doneOn: "2025-10-04", givenBy: null, title: "First aid", validUntil: null },
        },
      })
      .returning()
      .then(foundRow);

  const [answered, waiting] = [await send("one"), await send("two")];

  return {
    correctedProofId: proof.id,
    pastListId: pastList.id,
    sentCertificateId: answered.id,
    waitingCertificateId: waiting.id,
    warehouseProofId: warehouse.id,
  };
}

export async function addRequired(given: Given) {
  const { db, hasPolicy, people, refunds } = given;

  const forklifts = foundRow(
    await db
      .insert(tables.teamsTrainings)
      .values({
        answererId: people.elena.id,
        cardId: "us-forklifts",
        isOpen: true,
        state: "ready",
        title: "Forklifts",
      })
      .returning(),
  );

  if (hasPolicy) {
    await db
      .insert(tables.teamsTexts)
      .values({ hash: "how-we-refund", kind: "policy", language: "en", words: "Ask Elena first." });

    await db
      .update(tables.teamsTrainings)
      .set({ policyHash: "how-we-refund" })
      .where(eq(tables.teamsTrainings.id, refunds.trainingId));
  }

  const questions = await db
    .insert(tables.teamsNotes)
    .values(
      // Nobody asks somebody who isn't there.
      Object.entries(people)
        .filter(([persona]) => !OUTSIDE.has(persona))
        .map(([, { id }]) => ({
          fromId: people.carla.id,
          kind: "question",
          showsName: false,
          toId: id,
          trainingId: refunds.trainingId,
          words: "What if it broke on the way?",
        })),
    )
    .returning();

  return {
    ...(await addProofs(given)),
    forklifts: { trainingId: forklifts.id },
    questionTo: (persona: Persona) =>
      refunds.workOf(persona)
        ? (questions.find(({ toId }) => toId === people[persona].id)?.id ?? "")
        : "",
  };
}
