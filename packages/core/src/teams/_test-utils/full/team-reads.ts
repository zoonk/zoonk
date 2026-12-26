import { eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { NOTHING_MADE } from "../../joining/_utils/list-contract";
import { writeToPeople } from "../../results/write-to-people";
import { get } from "../ask-teams";
import { type TeamsWorld } from "../teams-world";
import { leaveUnsigned } from "../unsigned-work";
import { startTypedList } from "./fill-people";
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

const nothing = async (world: TeamsWorld) => {
  await finishTogether(world);
  return {};
};

const inOwnWorld = (read: Omit<FullRead, "isOwnWorld">): FullRead => ({
  ...read,
  isOwnWorld: true,
});

/** The list put Nina in a team, and then two entries of hers became one. */
async function joinNina({ addedListId, db, groupId, people }: TeamsWorld) {
  const { id: personId } = people.nina;
  const joined = [{ groupId: groupId("Warehouse"), leads: false, personId }];

  await db
    .update(tables.teamsImports)
    .set({ made: { ...NOTHING_MADE, joined, state: "added" } })
    .where(eq(tables.teamsImports.id, addedListId));

  await db
    .update(tables.teamsPeople)
    .set({ becameOneAt: new Date(Date.now() + MS_PER_DAY) })
    .where(eq(tables.teamsPeople.id, personId));

  return {};
}

/** On the list, and never came. */
async function placeOfCida({ db }: TeamsWorld) {
  const cida = await db.query.teamsPeople.findFirst({ where: { name: "Cida Alves" } });
  return { personId: foundRow(cida).id };
}

export const TEAM_READS: Partial<Record<string, readonly FullRead[]>> = {
  listPeopleLists: [inOwnWorld({ input: joinNina })],
  readPeopleList: [inOwnWorld({ input: startTypedList })],
  seeHome: [inOwnWorld({ input: (world) => leaveUnsigned(world, ["nina"]).then(() => ({})) })],
  seeMyTeam: [inOwnWorld({ as: "leo", input: nothing })],
  seePlace: [{ input: placeOfCida }],
  seeProgress: [
    inOwnWorld({ input: finishTogether }),
    inOwnWorld({ as: "leo", input: finishTogether }),
  ],
  seeResults: [inOwnWorld({ input: nothing })],
  seeTeamPractice: [inOwnWorld({ as: "leo", input: nothing })],
  seeTraining: [inOwnWorld({ input: finishTogether })],
  seeWritten: [{ as: "leo", input: writeToNina }],
};
