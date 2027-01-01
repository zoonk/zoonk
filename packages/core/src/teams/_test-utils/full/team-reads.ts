import { eq, foundRow, matching, tables } from "@zoonk/db";
import { applyPeopleList } from "../../joining/apply-people-list";
import { MOST_FACES } from "../../results/see-progress";
import { writeToPeople } from "../../results/write-to-people";
import { get } from "../ask-teams";
import { type TeamsWorld } from "../teams-world";
import { leaveUnsigned } from "../unsigned-work";
import { pickFaces } from "./fill-looks";
import { startTypedList } from "./fill-people";
import { findWritten } from "./fill-practice";
import { fillTopics } from "./fill-topics";
import { type FullRead } from "./full-read";

const LONG_AGO = new Date("2026-01-08");
const DONE = new Date("2026-03-04");

/** Six people of one team finished one course together, which is when a company hears about a team. */
async function finishTogether(world: TeamsWorld): Promise<{ trainingId: string }> {
  const { db: client, groupId, people, refunds } = world;
  const { trainingId } = refunds;

  await client
    .update(tables.teamsGroupPeople)
    .set({ joinedOn: LONG_AGO })
    .where(eq(tables.teamsGroupPeople.groupId, groupId("Support")));

  await client
    .update(tables.teamsWorks)
    .set({ doneOn: DONE, startedOn: LONG_AGO })
    .where(matching.teamsWorks({ trainingId }));

  const { id: assignmentId } = foundRow(
    await client
      .insert(tables.teamsAssignments)
      .values({ kind: "news", newsVersion: 2, trainingId, words: "A lead agrees now." })
      .returning(),
  );

  const news = { assignmentId, doneOn: new Date("2099-01-08"), kind: "news" as const, trainingId };

  await client.insert(tables.teamsWorks).values([
    { ...news, personId: people.nina.id },
    { ...news, personId: people.leo.id },
  ]);

  await client
    .insert(tables.teamsNotes)
    .values({
      createdAt: LONG_AGO,
      fromId: people.nina.id,
      kind: "feedback",
      trainingId,
      words: "The parcel one helped.",
    });

  await fillTopics(world);
  return { trainingId };
}

async function writeToNina(world: TeamsWorld) {
  const about = { id: world.refunds.trainingId, kind: "training" };

  await get(world, {
    as: "leo",
    capability: writeToPeople,
    sent: { about, personIds: [world.people.nina.id], words: "Is anything in your way?" },
  });

  return about;
}

/** Past what faces can show, so its teams are said. */
async function fillHall(world: TeamsWorld): Promise<{ trainingId: string }> {
  const { db: client, refunds } = world;
  const { assignmentId, trainingId } = refunds;

  const people = await client
    .insert(tables.teamsPeople)
    .values(
      Array.from({ length: MOST_FACES }, (_, place) => ({
        approvedAt: LONG_AGO,
        email: `hall-${place}@finch.example`,
        name: `Hall ${place}`,
      })),
    )
    .returning();

  await client
    .insert(tables.teamsStays)
    .values(people.map(({ id: personId }) => ({ fromDay: LONG_AGO, personId })));

  await client
    .insert(tables.teamsWorks)
    .values(
      people.map(({ id: personId }) => ({
        assignmentId,
        kind: "training" as const,
        personId,
        trainingId,
      })),
    );

  // Whoever keeps it right picked a face, where the others have a photo.
  await pickFaces(world, ["writer"]);
  return { trainingId };
}

/** A day that's still ahead is the only one a reminder says. */
async function waitForLater(world: TeamsWorld): Promise<{ trainingId: string }> {
  const { trainingId } = world.refunds;

  await world.db
    .update(tables.teamsWorks)
    .set({ dueOn: new Date("2099-01-08") })
    .where(matching.teamsWorks({ doneOn: { isNull: true }, trainingId }));

  await pickFaces(world, ["nina"]);
  return { trainingId };
}

const nothing = async (world: TeamsWorld) => {
  await finishTogether(world);
  return {};
};

const inOwnWorld = (read: Omit<FullRead, "isOwnWorld">): FullRead => ({
  ...read,
  isOwnWorld: true,
});

/** On the list, and never came. */
async function placeOfCida({ db }: TeamsWorld) {
  const cida = await db.query.teamsPeople.findFirst({ where: { name: "Cida Alves" } });
  return { personId: foundRow(cida).id };
}

async function addTypedList(world: TeamsWorld): Promise<{ listId: string }> {
  const { listId } = await startTypedList(world);
  const answers = { [`name:1:${world.people.noah.id}`]: true };
  await get(world, { capability: applyPeopleList, sent: { answers, listId } });
  return { listId };
}

export const TEAM_READS: Partial<Record<string, readonly FullRead[]>> = {
  listToRemind: [inOwnWorld({ input: waitForLater })],
  readListed: [inOwnWorld({ input: addTypedList })],
  readPeopleList: [inOwnWorld({ input: startTypedList })],
  seeHome: [inOwnWorld({ input: (world) => leaveUnsigned(world, ["nina"]).then(() => ({})) })],
  seeMyTeam: [inOwnWorld({ as: "leo", input: nothing })],
  seePlace: [{ input: placeOfCida }],
  seeProgress: [
    inOwnWorld({ input: finishTogether }),
    inOwnWorld({ as: "leo", input: finishTogether }),
    inOwnWorld({ input: fillHall }),
  ],
  seeResults: [inOwnWorld({ input: nothing })],
  seeTeamPractice: [inOwnWorld({ as: "leo", input: nothing })],
  seeTraining: [inOwnWorld({ input: finishTogether })],
  seeWhoPracticed: [{ input: findWritten }],
  seeWritten: [{ as: "leo", input: writeToNina }],
};
