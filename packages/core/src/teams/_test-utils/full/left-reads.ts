import { randomUUID } from "node:crypto";
import { eq, foundRow, matching, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { findLawCard } from "../../../requirements/requirements";
import { keepPastList } from "../../proof/keep-past-list";
import { writeLaw } from "../../work/_utils/kept-law";
import { keepText } from "../../work/texts";
import { anEmail } from "../an-email";
import { get } from "../ask-teams";
import { sheetOf } from "../files-of";
import { type TeamsWorld } from "../teams-world";
import { pickFaces } from "./fill-looks";
import { startPast } from "./fill-people";
import { type FullRead } from "./full-read";
import { keepByName } from "./law-reads";

const FAR = new Date("2099-01-08");
const DONE = new Date("2026-04-08");
/** One more than a page. */
const MANY = 51;

/** Paula left with a course, a law's records, a practice and a language. */
async function leaveRecords(world: TeamsWorld): Promise<{ personId: string }> {
  const { db, organizationId, people, refunds } = world;
  const { id: personId } = people.former;
  const record = { doneOn: DONE, personId, personName: "Paula Reyes", source: "here" as const };

  const cardId = "us-health-privacy-texas";
  const reader = { place: { country: "US", region: "TX" } };

  const cardHash = await keepText(
    db,
    writeLaw({ card: foundRow(findLawCard(cardId)), reader, taught: [] }),
  );

  await db.insert(tables.teamsProofs).values([
    { ...record, code: randomUUID(), keepUntil: FAR, title: "Forklifts" },
    { ...record, code: randomUUID(), fileUrl: sheetOf(organizationId), title: "First aid" },
    // Its law counts from a signature, and nobody told us the day of it.
    { ...record, cardHash, cardId, code: randomUUID(), title: "Health data" },
  ]);

  const given = await db
    .insert(tables.teamsAssignments)
    .values([
      { kind: "language", language: "es" },
      { kind: "news", newsVersion: 2, trainingId: refunds.trainingId, words: "A lead agrees now." },
    ])
    .returning();

  await db
    .insert(tables.teamsWorks)
    .values(
      given.map(({ id: assignmentId, kind, trainingId }) => ({
        assignmentId,
        doneOn: DONE,
        kind,
        personId,
        trainingId,
      })),
    );

  return { personId };
}

async function leaveMany(world: TeamsWorld): Promise<Record<string, never>> {
  const left = await world.db
    .insert(tables.teamsPeople)
    .values(
      Array.from({ length: MANY }, (_, index) => ({
        approvedAt: DONE,
        email: anEmail(),
        leftOn: new Date(),
        name: `Person ${index}`,
      })),
    )
    .returning();

  await world.db
    .insert(tables.teamsStays)
    .values(left.map(({ id: personId }) => ({ fromDay: DONE, personId, toDay: new Date() })));

  return {};
}

/** Nina starts in a week, and has something to do from then. */
async function startLater({
  db,
  people,
  practice: { situationId },
}: TeamsWorld): Promise<{ personId: string }> {
  const { id: personId } = people.nina;

  await db
    .insert(tables.teamsAssignments)
    .values({ forEveryone: true, kind: "situation", situationId, whoeverJoins: true });

  await db
    .update(tables.teamsPeople)
    .set({ firstDay: addDays(new Date(), DAYS_PER_WEEK) })
    .where(eq(tables.teamsPeople.id, personId));

  await db.delete(tables.teamsStays).where(eq(tables.teamsStays.personId, personId));
  await db.delete(tables.teamsWorks).where(matching.teamsWorks({ personId }));
  return { personId };
}

/** With all a law can want on the certificate of a class. */
async function teachWithEverything({ db, people, refunds }: TeamsWorld) {
  const personId = people.noah.id;
  const day = new Date("2026-03-20");

  await db
    .insert(tables.teamsProofs)
    .values({
      code: randomUUID(),
      doneOn: day,
      jobTitle: "Driver",
      personId,
      personName: "Noah Fischer",
      plannedMinutes: 480,
      source: "inPerson",
      taughtAt: "Albany",
      taughtBy: "Sam Okafor",
      taughtOn: day,
      taughtQualification: "Engineer",
      title: "Refunds",
      trainingId: refunds.trainingId,
      validUntil: new Date("2099-03-20"),
    });

  return { personId, trainingId: refunds.trainingId };
}

const inOwnWorld = (input: FullRead["input"]): FullRead => ({ input, isOwnWorld: true });

/** What's kept of whoever left, and what waits for whoever isn't there yet. */
export const LEFT_READS: Partial<Record<string, readonly FullRead[]>> = {
  listEveryProof: [inOwnWorld(leaveRecords)],
  listPastLists: [
    inOwnWorld(async (world) => {
      const listId = await startPast(world);
      await get(world, { capability: keepPastList, sent: { isKept: true, listId } });
      await keepByName(world);
      return {};
    }),
  ],
  listWhoLeft: [inOwnWorld(leaveMany)],
  previewGiving: [
    inOwnWorld(async (world) => {
      const { personId } = await startLater(world);

      await world.db.update(tables.teamsCompanies).set({ languages: ["en", "pl"] });

      return {
        to: { groupIds: [], kind: "some", personIds: [personId] },
        what: { kind: "training", trainingId: world.refunds.trainingId },
      };
    }),
  ],
  readRequired: [
    inOwnWorld(async (world) => {
      const { trainingId } = await teachWithEverything(world);
      await pickFaces(world, ["noah"]);
      return { trainingId };
    }),
  ],
  seePerson: [inOwnWorld(startLater)],
  seeRecord: [inOwnWorld(teachWithEverything)],
  seeWhoLeft: [inOwnWorld(leaveRecords)],
};
