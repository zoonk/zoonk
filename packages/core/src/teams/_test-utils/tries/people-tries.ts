import { randomUUID } from "node:crypto";
import { eq, foundRow, matching, tables } from "@zoonk/db";
import { startedListOutput } from "../../joining/_utils/dropped-list";
import { makeJoinLink } from "../../joining/join-links";
import { makePath } from "../../path/make-path";
import { makeInspectorLink } from "../../proof/inspector";
import { readPastTraining } from "../../proof/past-training";
import { get } from "../ask-teams";
import { innerTeams } from "../capabilities";
import { startList } from "../full/fill-people";
import { YORK, takeUpLaw } from "../full/law-reads";
import { payForPeople } from "../full/money-reads";
import { invitePerson } from "../invite-person";
import { SHOPS, moveOurVersion } from "../our-trainings";
import { type TeamsWorld } from "../teams-world";
import { type Try } from "./try";

const FAR_OFF = new Date("2099-01-05");

async function takeUp(world: TeamsWorld): Promise<{ trainingId: string }> {
  return { trainingId: await takeUpLaw(world) };
}

const askedToJoin = ({ people }: TeamsWorld) => ({ personIds: [people.waiting.id] });

/** Last year's paper list, read and not added yet. */
async function readPast(world: TeamsWorld) {
  const { id: listId } = startedListOutput.parse(
    await get(world, {
      capability: innerTeams("startPastTraining"),
      sent: {
        fileName: "2025.csv",
        sheets: [
          {
            name: null,
            rows: [
              ["Name", "Course", "Completed"],
              ["Nina Park", "Fire safety", "2025-10-04"],
            ],
          },
        ],
      },
    }),
  );

  const { kinds } = await get(world, { capability: readPastTraining, sent: { listId } });
  return { listId, places: Object.fromEntries(kinds.map(({ key }) => [key, null])) };
}

/** Last year's list, with somebody the company doesn't have. */
async function startStranger(world: TeamsWorld) {
  const { id: listId } = startedListOutput.parse(
    await get(world, {
      capability: innerTeams("startPastTraining"),
      sent: {
        fileName: null,
        sheets: [
          {
            name: null,
            rows: [
              ["Name", "Fire safety"],
              ["Joanne Walker", "2025-10-04"],
            ],
          },
        ],
      },
    }),
  );

  return { listId };
}

/** Added out of work hours, so their first invitation waits. */
async function holdInvitation(world: TeamsWorld) {
  const { person } = await invitePerson(world);
  const fromDay = new Date("2026-01-08");

  await world.db.insert(tables.teamsStays).values({ fromDay, personId: person.id });

  await world.db
    .insert(tables.teamsMessages)
    .values({
      about: "start",
      day: FAR_OFF,
      kind: "invite",
      notBefore: FAR_OFF,
      personId: person.id,
    });

  return {};
}

export const PEOPLE_TRIES: Partial<Record<string, Try>> = {
  addLaw: { input: () => ({ cardId: SHOPS, schedule: "small" }) },
  addPastTraining: { input: readPast },
  applyPeopleList: { input: startList },
  approvePeople: { as: "maya", input: askedToJoin },
  askOwnerToPay: { input: () => ({ words: "Could you add a card?" }), isPaid: false },
  bringBackPerson: { input: ({ people }) => ({ personId: people.former.id }) },
  changeEmail: {
    input: async (world) => ({
      email: "noah.fischer@home.example",
      personId: (await invitePerson(world)).person.id,
    }),
  },
  changeGroupPeople: {
    input: ({ groupId, people }) => ({
      groups: [{ add: [people.carla.id], groupId: groupId("Support") }],
    }),
  },
  changeLawCourse: { input: takeUp },
  changeLawSchedule: {
    input: async (world) => ({ schedule: "small", trainingId: await takeUpLaw(world, SHOPS) }),
  },
  correctProof: {
    input: ({ warehouseProofId }) => ({
      changes: { taughtBy: "Sam B. Okafor" },
      proofId: warehouseProofId,
      why: "His whole name",
    }),
  },
  declinePeople: { as: "maya", input: askedToJoin },
  deleteRecords: {
    input: async ({ db, people }) => {
      await db
        .insert(tables.teamsProofs)
        .values({
          code: randomUUID(),
          doneOn: new Date("2026-04-08"),
          personId: people.former.id,
          personName: "Paula Reyes",
          source: "here",
          title: "Safe lifting",
        });

      return { personId: people.former.id };
    },
  },
  dropPath: {
    input: (world) =>
      get(world, { capability: makePath, sent: { from: { kind: "ready", readyId: "shop" } } }),
  },
  inviteAgain: {
    input: async ({ db, people }) => {
      await db
        .update(tables.teamsPeople)
        .set({ userId: null })
        .where(eq(tables.teamsPeople.id, people.noah.id));

      return { personId: people.noah.id };
    },
  },
  keepPastList: {
    input: async (world) => ({ isKept: true, listId: (await readPast(world)).listId }),
  },
  markClosed: { input: () => ({}), isPaid: false },
  readPeopleList: { input: startList },
  sayWhoIsOnList: {
    input: async (world) => ({
      ...(await startStranger(world)),
      personId: world.people.nina.id,
      strangerId: "joanne walker",
    }),
  },
  seeHeldInvitations: { input: holdInvitation },
  seePeopleBill: { input: payForPeople, isPaid: false },
  sendInvitations: { input: holdInvitation },
  sendToChat: {
    input: async ({ db, refunds }) => {
      await db.delete(tables.teamsGroups).where(matching.teamsGroups({ name: "Warehouse" }));

      return {
        maxPeople: 5,
        teamName: "Support",
        what: { kind: "training", trainingId: refunds.trainingId },
      };
    },
  },
  startStrangers: { input: startStranger },
  stopInspectorLink: {
    input: async (world) => {
      await get(world, { capability: makeInspectorLink, sent: { days: 7 } });
      const link = await world.db.query.teamsLinks.findFirst({ where: { kind: "inspect" } });
      return { linkId: foundRow(link).id };
    },
  },
  stopJoinLink: {
    input: async (world) => {
      await get(world, { capability: makeJoinLink, sent: { maxPeople: 5 } });
      const link = await world.db.query.teamsLinks.findFirst({ where: { kind: "join" } });
      return { linkId: foundRow(link).id };
    },
  },
  takeBack: {
    input: async ({ db, people, refunds }) => {
      await db
        .insert(tables.teamsAssignmentTargets)
        .values({ assignmentId: refunds.assignmentId, personId: people.noah.id });

      return { workId: refunds.workOf("noah") };
    },
  },
  takeOutPerson: { input: ({ people }) => ({ personId: people.nina.id }) },
  tellLawChange: {
    input: async (world) => {
      const law = await takeUp(world);

      await world.db
        .update(tables.teamsTrainings)
        .set({ state: "ready" })
        .where(eq(tables.teamsTrainings.id, law.trainingId));

      await moveOurVersion(YORK);
      return law;
    },
  },
  undoPastTraining: {
    input: async (world) => {
      const { listId, places } = await readPast(world);
      await get(world, { capability: innerTeams("addPastTraining"), sent: { listId, places } });
      return { listId };
    },
  },
  undoPeopleList: {
    input: async (world) => {
      const list = await startList(world);
      await get(world, { capability: innerTeams("applyPeopleList"), sent: list });
      return list;
    },
  },
  writeListEmails: {
    input: async (world) => ({
      ...(await startList(world)),
      emails: { "1": "elena.p@home.example" },
    }),
  },
};
