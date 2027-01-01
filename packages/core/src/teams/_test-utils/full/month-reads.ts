import { eq, foundRow, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { givePath } from "../../path/give-path";
import { makePath } from "../../path/make-path";
import { get } from "../ask-teams";
import { makeCatalogCourse } from "../catalog-course";
import { type TeamsWorld } from "../teams-world";
import { pickFaces } from "./fill-looks";
import { type FullRead } from "./full-read";

const today = () => new Date(new Date().toISOString().slice(0, "2026-01-15".length));

/** Nina's first month starts today, with something of each kind and people who have a part in it. */
async function startMonth(world: TeamsWorld): Promise<string> {
  const { db: client, groupId, people, practice, refunds } = world;
  const who = { kind: "person", personId: people.marcus.id };

  await client
    .update(tables.teamsPeople)
    .set({
      awayUntil: new Date("2099-01-08"),
      buddyId: people.marcus.id,
      buddyUntil: new Date("2099-01-08"),
      firstDay: today(),
    })
    .where(eq(tables.teamsPeople.id, people.nina.id));

  await client.update(tables.teamsAssignments).set({ stoppedAt: new Date() });

  await client.delete(tables.teamsWorks).where(eq(tables.teamsWorks.personId, people.nina.id));

  const { pathId } = await get(world, {
    as: "writer",
    capability: makePath,
    sent: {
      from: {
        kind: "rows",
        things: [
          { at: "09:00", day: 0, kind: "do", who, words: "Laptop and badge" },
          { at: "09:30", day: 1, kind: "do", who, words: "Listen to three calls" },
          { at: null, day: 1, kind: "learn", trainingId: refunds.trainingId },
          { at: "11:00", day: 1, kind: "practice", situationId: practice.situationId },
          { at: null, day: 1, kind: "meet", who: { kind: "buddy" }, words: "Coffee together" },
          { at: null, day: 1, kind: "do", who: null, words: "Read ten chats" },
          { at: null, day: 1, kind: "say", who: { kind: "lead" }, words: "Ready for calls?" },
        ],
        title: "First month, starting today",
      },
    },
  });

  await get(world, {
    capability: givePath,
    sent: { pathId, to: { groupIds: [groupId("Support")], kind: "groups" } },
  });

  await get(world, {
    capability: givePath,
    sent: { pathId, to: { day: toIsoDay(today()), kind: "person", personId: people.nina.id } },
  });

  const [first] = await client.query.teamsAssignments.findMany({
    where: { targets: { personId: people.nina.id }, words: "Read ten chats" },
  });

  await client
    .update(tables.teamsWorks)
    .set({ doneOn: today(), startedOn: today() })
    .where(eq(tables.teamsWorks.assignmentId, foundRow(first).id));

  return pathId;
}

/** Their course is one with chapters now. */
export async function takeChapters({
  db: client,
  refunds,
}: TeamsWorld): Promise<Record<string, never>> {
  const { courseId, lessonIds, write } = await makeCatalogCourse([["Cells"], ["Charts"]]);
  await write(lessonIds);

  await client
    .update(tables.teamsEditions)
    .set({ courseId })
    .where(eq(tables.teamsEditions.trainingId, refunds.trainingId));

  return {};
}

const inOwnWorld = (input: FullRead["input"], as?: FullRead["as"]): FullRead => ({
  input,
  isOwnWorld: true,
  ...(as && { as }),
});

const none = async (world: TeamsWorld) => {
  await startMonth(world);
  return {};
};

/** Marcus starts beside her, and kept his photo. */
const withAnother = async (world: TeamsWorld) => {
  const pathId = await startMonth(world);
  const personId = world.people.marcus.id;

  await world.db
    .update(tables.teamsPeople)
    .set({ firstDay: today() })
    .where(eq(tables.teamsPeople.id, personId));

  await get(world, {
    capability: givePath,
    sent: { pathId, to: { day: toIsoDay(today()), kind: "person", personId } },
  });

  return {};
};

const aboutNina = async (world: TeamsWorld) => {
  await startMonth(world);
  return { personId: world.people.nina.id };
};

export const MONTH_READS: Partial<Record<string, readonly FullRead[]>> = {
  listGoing: [inOwnWorld(none)],
  listPaths: [inOwnWorld(none)],
  seeFirstMonth: [inOwnWorld(aboutNina), inOwnWorld(aboutNina, "leo")],
  seeGroup: [
    inOwnWorld(async (world) => {
      await startMonth(world);
      return { groupId: world.groupId("Support") };
    }),
  ],
  seeNewPeopleToMe: [inOwnWorld(none, "marcus"), inOwnWorld(withAnother, "leo")],
  seePath: [inOwnWorld(async (world) => ({ pathId: await startMonth(world) }), "writer")],
  seeToday: [
    inOwnWorld(none, "nina"),
    /** What her lead gave her, outside any month. */
    inOwnWorld(async ({ db: client, people }) => {
      await client.update(tables.teamsAssignments).set({ givenById: people.leo.id });
      return {};
    }, "nina"),
    inOwnWorld(async (world) => {
      await startMonth(world);
      await pickFaces(world, ["marcus"]);
      const leo = world.people.leo.id;
      await world.db.update(tables.teamsAssignments).set({ givenById: leo });

      await world.db
        .insert(tables.teamsNotes)
        .values({
          answer: "Ask me.",
          answeredAt: new Date(),
          fromId: world.people.nina.id,
          kind: "question",
          toId: leo,
          words: "Who says yes above $1,000?",
        });

      return takeChapters(world);
    }, "nina"),
  ],
};
