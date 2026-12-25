import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { createCertificateCode } from "../../../certificates/_utils/certificate-code";
import { payloadSchema } from "../../proposals/proposal-contract";
import { answerLawQuestion } from "../../required/law-list";
import { tickDuty } from "../../required/tick-duty";
import { readBrief, toBrief } from "../../trainings/brief";
import { get } from "../ask-teams";
import { type TeamsWorld } from "../teams-world";
import { type FullRead } from "./full-read";

const MANY = 210;
const MONTH = "2026-01";

async function tickForklifts(world: TeamsWorld): Promise<{ trainingId: string }> {
  const { trainingId } = world.forklifts;

  await get(world, {
    capability: tickDuty,
    sent: { askId: "certification", isDone: true, trainingId },
  });

  return { trainingId };
}

/** More than any list shows at once. */
async function fillManyPeople(world: TeamsWorld): Promise<Record<string, never>> {
  const { db: client, groupId, refunds } = world;
  const { trainingId } = refunds;

  const users = await db
    .insert(tables.users)
    .values(
      Array.from({ length: MANY }, (_, index) => ({
        email: `${randomUUID()}@finch.example`,
        name: `Person ${index}`,
      })),
    )
    .returning();

  const people = await client
    .insert(tables.teamsPeople)
    .values(users.map(({ id, name }) => ({ approvedAt: new Date(), name, userId: id })))
    .returning();

  await client
    .insert(tables.teamsGroupPeople)
    .values(
      people.map(({ id }) => ({ groupId: groupId("Support"), joinedOn: new Date(), personId: id })),
    );

  await client
    .insert(tables.teamsWorks)
    .values(
      people.map(({ id }) => ({
        assignmentId: refunds.assignmentId,
        kind: "training" as const,
        personId: id,
        trainingId,
      })),
    );

  await client
    .insert(tables.teamsProofs)
    .values(
      people.map(({ id, name }) => ({
        code: createCertificateCode(),
        doneOn: new Date("2026-04-08"),
        personId: id,
        personName: name,
        source: "here" as const,
        title: "Refunds after 30 days",
      })),
    );

  return {};
}

const inOwnWorld = (input: FullRead["input"], more: Partial<FullRead> = {}): FullRead => ({
  input,
  isOwnWorld: true,
  ...more,
});

export const COMPANY_READS: Partial<Record<string, readonly FullRead[]>> = {
  listEveryProof: [inOwnWorld(fillManyPeople)],
  listPaidMinutes: [{ input: () => ({ month: new Date().toISOString().slice(0, MONTH.length) }) }],
  listPeople: [inOwnWorld(fillManyPeople)],
  listProgress: [
    inOwnWorld(async (world) => {
      await fillManyPeople(world);
      return { trainingId: world.refunds.trainingId };
    }),
  ],
  listSentCertificates: [
    inOwnWorld(async ({ db: client, organizationId, people }) => {
      await client
        .insert(tables.teamsImports)
        .values({
          kind: "proofs",
          rows: {
            file: `sources/teams/${organizationId}/${people.nina.id}/${randomUUID()}.pdf`,
            kind: "certificate",
            personId: people.nina.id,
            said: {
              doneOn: "2026-04-08",
              givenBy: "Red Cross",
              title: "First aid",
              validUntil: "2099-01-08",
            },
          },
        });

      return {};
    }),
  ],
  listSignedWords: Array.from({ length: 3 }, (_, after) => ({ input: () => ({ after }) })),
  previewGiving: [
    {
      input: ({ draft }) => ({
        to: { kind: "everyone" },
        what: { kind: "training", trainingId: draft.trainingId },
      }),
    },
  ],
  readLawList: [
    inOwnWorld(async (world) => {
      await world.db.update(tables.teamsCompanies).set({ size: null, work: ["retail"] });

      await get(world, {
        capability: answerLawQuestion,
        sent: { answer: { key: "company:handlesHealthRecords", kind: "skipped" } },
      });

      return {};
    }),
  ],
  readRequired: [inOwnWorld(tickForklifts)],
  searchMade: [{ input: () => ({ search: "refund" }) }, { input: () => ({ search: "forklift" }) }],
  seeCourseChanges: [
    inOwnWorld(async ({ db: client, draft, practice }) => {
      await client
        .update(tables.teamsPoints)
        .set({
          earlierWords: "Above $1,000.",
          situationId: practice.situationId,
          state: "practiced",
        })
        .where(eq(tables.teamsPoints.id, draft.pointId));

      return { trainingId: draft.trainingId };
    }),
  ],
  seeHome: [
    inOwnWorld(async ({ db: client, forklifts }) => {
      await client.delete(tables.teamsNotes);
      await client.delete(tables.teamsProposals);

      await client
        .update(tables.teamsWorks)
        .set({ doneOn: null, dueOn: addDays(new Date(), 2) })
        .where(eq(tables.teamsWorks.trainingId, forklifts.trainingId));

      return {};
    }),
  ],
  seePerson: [
    inOwnWorld(async ({ db: client, people }) => {
      const personId = people.nina.id;

      await client
        .insert(tables.teamsProofs)
        .values({
          code: createCertificateCode(),
          doneOn: new Date("2026-04-08"),
          personId,
          personName: "Nina Park",
          source: "elsewhere",
          title: "First aid",
          validUntil: new Date("2099-01-08"),
        });

      return { personId };
    }),
  ],
  seeProposal: [
    inOwnWorld(async ({ db: client, draft: { proposalId }, refunds: { trainingId } }) => {
      await client
        .update(tables.teamsProposals)
        .set({
          payload: payloadSchema.parse({
            give: {
              by: { days: 14, kind: "daysIn" },
              to: { kind: "everyone" },
              what: { kind: "training", trainingId },
            },
          }),
        })
        .where(eq(tables.teamsProposals.id, proposalId));

      return { proposalId };
    }),
  ],
  seeTraining: [
    inOwnWorld(async ({ db: client, draft: { trainingId }, people }) => {
      const { brief } = foundRow(
        await client.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
      );

      const note = foundRow(
        await client
          .insert(tables.teamsNotes)
          .values({
            fromId: people.writer.id,
            kind: "question",
            toId: people.leo.id,
            trainingId,
            words: "Who pays?",
          })
          .returning(),
      );

      const { questions, ...said } = readBrief(brief);

      await client
        .update(tables.teamsTrainings)
        .set({
          brief: toBrief({
            ...said,
            questions: questions.map((one) => ({ ...one, noteId: note.id })),
          }),
        })
        .where(eq(tables.teamsTrainings.id, trainingId));

      return { trainingId };
    }),
  ],
};
