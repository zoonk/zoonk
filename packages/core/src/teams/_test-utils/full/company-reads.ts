import { randomUUID } from "node:crypto";
import { db, eq, foundRow, inArray, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { createRandomCode } from "../../../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../../../certificates/certificate-contract";
import { type GivenBy } from "../../giving/_utils/give-contract";
import { readToday } from "../../people/_utils/read-today";
import { payloadSchema } from "../../proposals/proposal-contract";
import { changeLawSchedule } from "../../required/add-law";
import { tickDuty } from "../../required/tick-duty";
import { get } from "../ask-teams";
import { SHOPS } from "../our-trainings";
import { type TeamsWorld } from "../teams-world";
import { type FullRead } from "./full-read";
import { takeUpLaw } from "./law-reads";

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
    .values(
      users.map(({ email, id, name }) => ({ approvedAt: new Date(), email, name, userId: id })),
    )
    .returning();

  await client
    .insert(tables.teamsStays)
    .values(people.map(({ id: personId }) => ({ fromDay: new Date("2026-04-01"), personId })));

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
        code: createRandomCode(CERTIFICATE_CODE_LENGTH),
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

function placedIn(place: Partial<typeof tables.teamsCompanies.$inferInsert>) {
  return inOwnWorld(async (world) => {
    await world.db.update(tables.teamsCompanies).set(place);
    return {};
  });
}

function proposeBy(by: GivenBy) {
  return inOwnWorld(async ({ db: client, draft: { proposalId }, refunds: { trainingId } }) => {
    await client
      .update(tables.teamsProposals)
      .set({
        payload: payloadSchema.parse({
          give: { by, to: { kind: "everyone" }, what: { kind: "training", trainingId } },
        }),
      })
      .where(eq(tables.teamsProposals.id, proposalId));

    return { proposalId };
  });
}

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
  listRoles: [placedIn({ emailDomain: "finch.example" })],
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
  listTargets: [inOwnWorld(({ people }) => ({ personIds: [people.marcus.id, people.nina.id] }))],
  previewGiving: [
    {
      input: ({ draft }) => ({
        to: { kind: "everyone" },
        what: { kind: "training", trainingId: draft.trainingId },
      }),
    },
  ],
  readLawList: [
    placedIn({ region: null }),
    placedIn({ work: ["food", "retail"] }),
    // Its permits last less the first time.
    placedIn({ region: "WA", work: ["food"] }),
    placedIn({ country: "DE", region: null }),
    { input: () => ({ place: "PT" }) },
  ],
  readRequired: [
    inOwnWorld(tickForklifts),
    inOwnWorld(async (world) => {
      const trainingId = await takeUpLaw(world, SHOPS);
      await get(world, { capability: changeLawSchedule, sent: { schedule: "small", trainingId } });
      return { trainingId };
    }),
  ],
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
  seeDaysAhead: [
    /** Two start on one day, one of them with a face they picked, and a course has the day after. */
    inOwnWorld(async ({ db: client, people, refunds }) => {
      await client
        .update(tables.teamsPeople)
        .set({ firstDay: addDays(new Date(), 2) })
        .where(inArray(tables.teamsPeople.id, [people.leo.id, people.marcus.id]));

      await client
        .update(tables.teamsWorks)
        .set({ doneOn: null, dueOn: addDays(new Date(), 3) })
        .where(eq(tables.teamsWorks.trainingId, refunds.trainingId));

      return {};
    }),
    /** They start today. */
    inOwnWorld(async ({ db: client, people }) => {
      const { today } = await readToday(client, new Date());

      await client
        .update(tables.teamsPeople)
        .set({ firstDay: today })
        .where(inArray(tables.teamsPeople.id, [people.leo.id, people.marcus.id]));

      return {};
    }),
  ],
  seeHome: [
    /** Nina showed Leo a practice. */
    inOwnWorld(() => ({}), { as: "leo" }),
    /** Somebody has to teach it. */
    inOwnWorld(async ({ db: client, forklifts: { trainingId }, people }) => {
      const { id: assignmentId } = foundRow(
        await client
          .insert(tables.teamsAssignments)
          .values({ kind: "training", trainingId })
          .returning(),
      );

      await client
        .insert(tables.teamsWorks)
        .values({
          assignmentId,
          dueOn: addDays(new Date(), 2),
          kind: "training",
          personId: people.nina.id,
          trainingId,
        });

      return {};
    }),
  ],
  seePerson: [
    inOwnWorld(async ({ db: client, people }) => {
      const personId = people.nina.id;

      await client
        .insert(tables.teamsProofs)
        .values({
          code: createRandomCode(CERTIFICATE_CODE_LENGTH),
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
    proposeBy({ days: 14, kind: "daysIn" }),
    proposeBy({ kind: "monthsIn", months: 6 }),
  ],
};
