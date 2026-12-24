import { randomUUID } from "node:crypto";
import { type SystemDb } from "../access/system-db";
import { sheetOf } from "./files-of";
import { type Persona } from "./teams-world";

type Given = {
  db: SystemDb;
  /** Whether the course given to Support has rules to sign, which every finish of it then waits for. */
  hasPolicy: boolean;
  organizationId: string;
  people: Record<Persona, { id: string }>;
  refunds: { trainingId: string; workOf: (persona: Persona) => string };
};

/** A corrected record of Noah's, a list already added and a certificate he sent. */
async function addProofs({ db, organizationId, people: { carla, noah } }: Given) {
  const record = {
    doneOn: new Date("2026-03-20"),
    personId: noah.id,
    personName: "Noah Fischer",
    source: "inPerson" as const,
    taughtBy: "Sam Okafor",
    title: "First aid",
  };

  const proof = await db.teamsProof.create({
    data: {
      ...record,
      code: randomUUID(),
      fileUrl: sheetOf(organizationId),
      taughtBy: "S. Okafor",
    },
  });

  await db.teamsProof.create({
    data: { ...record, code: randomUUID(), correctsId: proof.id, why: "The whole name" },
  });

  const warehouse = await db.teamsProof.create({
    data: {
      ...record,
      code: randomUUID(),
      fileUrl: sheetOf(organizationId),
      personId: carla.id,
      personName: "Carla Mendes",
    },
  });

  const pastList = await db.teamsImport.create({
    data: {
      appliedAt: new Date(),
      fileName: "2025.csv",
      kind: "proofs",
      rows: { kind: "list", lines: [] },
    },
  });

  const send = (name: string) =>
    db.teamsImport.create({
      data: {
        kind: "proofs",
        rows: {
          file: `https://files.private.blob.vercel-storage.com/teams-people/${organizationId}-${noah.id}/${name}.jpg`,
          kind: "certificate",
          personId: noah.id,
          said: { doneOn: "2025-10-04", givenBy: null, title: "First aid", validUntil: null },
        },
      },
    });

  const [answered, waiting] = [await send("one"), await send("two")];

  return {
    correctedProofId: proof.id,
    pastListId: pastList.id,
    sentCertificateId: answered.id,
    /** Nobody answers this one, so its photo stays to be seen. */
    waitingCertificateId: waiting.id,
    warehouseProofId: warehouse.id,
  };
}

/** What a law's side of a company has: a training, a policy, questions and proofs from elsewhere. */
export async function addRequired(given: Given) {
  const { db, hasPolicy, people, refunds } = given;

  /** One only a person teaches, open to everybody and given to nobody. */
  const forklifts = await db.teamsTraining.create({
    data: {
      answererId: people.elena.id,
      cardId: "us-forklifts",
      isOpen: true,
      state: "ready",
      title: "Forklifts",
    },
  });

  if (hasPolicy) {
    await db.teamsText.create({
      data: { hash: "how-we-refund", kind: "policy", language: "en", words: "Ask Elena first." },
    });

    await db.teamsTraining.updateMany({
      data: { policyHash: "how-we-refund" },
      where: { id: refunds.trainingId },
    });
  }

  const questions = await db.teamsNote.createManyAndReturn({
    data: Object.values(people).map(({ id }) => ({
      fromId: people.carla.id,
      kind: "question" as const,
      showsName: false,
      toId: id,
      trainingId: refunds.trainingId,
      words: "What if it broke on the way?",
    })),
  });

  return {
    ...(await addProofs(given)),
    forklifts: { trainingId: forklifts.id },
    /** A question somebody has to answer, when they were given that course. */
    questionTo: (persona: Persona) =>
      refunds.workOf(persona)
        ? (questions.find(({ toId }) => toId === people[persona].id)?.id ?? "")
        : "",
  };
}
