import { randomUUID } from "node:crypto";
import { eq, db as everyDb, foundRow, matching, tables } from "@zoonk/db";
import { lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { addDays } from "@zoonk/utils/calendar-day";
import { addLaw } from "../../required/add-law";
import { changeLawCourse } from "../../required/change-law-course";
import { recordTaught } from "../../required/record-taught";
import { saveLawPart } from "../../required/save-law-part";
import { tickDuty } from "../../required/tick-duty";
import { get } from "../ask-teams";
import { writeOurTrainings } from "../our-trainings";
import { type TeamsWorld } from "../teams-world";
import { type FullRead } from "./full-read";

export const YORK = "us-harassment-new-york";
const RECEIPT = { askId: "receipt", isDone: true };

export async function takeUpLaw(world: TeamsWorld, cardId = YORK): Promise<string> {
  await writeOurTrainings(YORK, cardId);
  return get(world, { capability: addLaw, sent: { cardId } }).then(({ id }) => id);
}

/** A law's course with everything the company says for it, given to a team whose lead was excused. */
export async function fillLaw(world: TeamsWorld): Promise<string> {
  const { db, groupId, people } = world;
  const trainingId = await takeUpLaw(world);
  const { id: iconId } = foundRow(await lessonIconFixture());

  // As our run leaves each lesson.
  await everyDb
    .update(tables.lessons)
    .set({ iconId })
    .where(matching.lessons({ identityKey: { like: `teams-law:${YORK}:%` } }));

  await get(world, {
    capability: saveLawPart,
    sent: {
      answererId: people.elena.id,
      otherAnswererId: people.leo.id,
      policy: { language: "en", title: "Our policy", words: "Tell somebody you trust." },
      technicalLead: { name: "Renata Prado", qualification: "Engineer" },
      trainingId,
      words: { reportingChannel: "people@finch.example" },
    },
  });

  await db
    .update(tables.teamsTrainings)
    .set({ state: "ready" })
    .where(eq(tables.teamsTrainings.id, trainingId));

  const { id: assignmentId } = foundRow(
    await db
      .insert(tables.teamsAssignments)
      .values({ dueOn: new Date("2099-01-08"), everyMonths: 12, kind: "training", trainingId })
      .returning(),
  );

  await db
    .insert(tables.teamsAssignmentTargets)
    .values({ assignmentId, groupId: groupId("Support") });

  await db
    .insert(tables.teamsWorks)
    .values(
      (["nina", "leo"] as const).map((persona) => ({
        assignmentId,
        dueOn: new Date("2099-01-08"),
        ...(persona === "leo" && { excusedUntil: new Date("2099-01-01"), excusedWhy: "On leave" }),
        kind: "training" as const,
        personId: people[persona].id,
        trainingId,
      })),
    );

  return trainingId;
}

/** In a room, where what's left is a sheet signed by hand. */
async function teachInRoom(world: TeamsWorld): Promise<string> {
  await world.db.update(tables.teamsCompanies).set({ country: "BR", region: null });
  const trainingId = await takeUpLaw(world, "br-heights");

  await get(world, {
    capability: saveLawPart,
    sent: { technicalLead: { name: "Renata Prado", qualification: "Engineer" }, trainingId },
  });

  await world.db
    .update(tables.teamsPeople)
    .set({ number: "1042" })
    .where(eq(tables.teamsPeople.id, world.people.carla.id));

  await get(world, {
    capability: recordTaught,
    sent: {
      at: "Curitiba",
      by: "Sam Okafor",
      day: "2026-04-07",
      personIds: [world.people.carla.id],
      trainingId,
    },
  });

  await world.db
    .update(tables.teamsWorks)
    .set({ language: "pt" })
    .where(eq(tables.teamsWorks.trainingId, trainingId));

  return trainingId;
}

/** Two hours of it, as Connecticut asks, with its first lesson begun. */
async function beginHours(world: TeamsWorld): Promise<{ trainingId: string; workId: string }> {
  const { db, people, refunds } = world;
  await db.update(tables.teamsCompanies).set({ region: "CT" });

  await db
    .update(tables.teamsTrainings)
    .set({ cardId: "us-harassment-connecticut-delaware-maine" })
    .where(eq(tables.teamsTrainings.id, refunds.trainingId));

  const workId = refunds.workOf("nina");

  await db
    .insert(tables.teamsOwnParts)
    .values({
      language: "en",
      lessonId: foundRow(refunds.lessons[0]).id,
      lessonVersion: 1,
      position: 0,
      seconds: 600,
      trainingId: refunds.trainingId,
      userId: people.nina.userId,
      workId,
    });

  return { trainingId: refunds.trainingId, workId };
}

const inOwnWorld = (read: Omit<FullRead, "isOwnWorld">): FullRead => ({
  ...read,
  isOwnWorld: true,
});

const aboutLaw = inOwnWorld({ input: async (world) => ({ trainingId: await fillLaw(world) }) });
const inRoom = inOwnWorld({ input: async (world) => ({ trainingId: await teachInRoom(world) }) });

const aboutHours = inOwnWorld({
  input: (world) => beginHours(world).then(({ trainingId }) => ({ trainingId })),
});

const theirOwn = inOwnWorld({
  input: async (world) => {
    const trainingId = await takeUpLaw(world);
    await get(world, { capability: changeLawCourse, sent: { trainingId } });
    await world.db.update(tables.teamsPoints).set({ state: "open" });
    return { trainingId };
  },
});

/** From before the company used Zoonk, so no training of its own. */
export async function keepByName({ db, people }: TeamsWorld): Promise<void> {
  await db
    .insert(tables.teamsProofs)
    .values({
      code: `harassment-2025-${randomUUID()}`,
      doneOn: new Date("2025-10-04"),
      personId: people.noah.id,
      personName: "Noah Fischer",
      source: "beforeZoonk",
      title: "Sexual harassment 2025",
    });
}

/** What a law's course has left for somebody it was given to. */
const ninasLaw = inOwnWorld({
  as: "nina",
  input: async (world) => {
    const trainingId = await fillLaw(world);

    const work = await world.db.query.teamsWorks.findFirst({
      where: { personId: world.people.nina.id, trainingId },
    });

    return { workId: foundRow(work).id };
  },
});

export const LAW_READS: Partial<Record<string, readonly FullRead[]>> = {
  listGiveable: [
    inOwnWorld({ input: (world) => fillLaw(world).then(() => ({})) }),
    // Delaware says by when somebody new takes it.
    inOwnWorld({
      input: async (world) => {
        await world.db.update(tables.teamsCompanies).set({ region: "DE" });
        const id = await takeUpLaw(world, "us-harassment-connecticut-delaware-maine");

        await world.db
          .update(tables.teamsTrainings)
          .set({ state: "ready" })
          .where(eq(tables.teamsTrainings.id, id));

        return {};
      },
    }),
  ],
  listRequired: [
    inOwnWorld({
      input: async (world) => {
        await fillLaw(world);
        await keepByName(world);
        return {};
      },
    }),
    inOwnWorld({
      input: async (world) => {
        await world.db.update(tables.teamsCompanies).set({ region: "WA", work: ["food"] });
        await takeUpLaw(world, "us-food-handlers");
        return {};
      },
    }),
  ],
  readInspectorFile: [
    {
      input: async (world) => {
        const { trainingId } = world.forklifts;

        await get(world, {
          capability: tickDuty,
          sent: { askId: "certification", isDone: true, trainingId },
        });

        return { shown: { from: "2025-01-01", to: "2099-01-01", trainingIds: [trainingId] } };
      },
    },
    inOwnWorld({ input: async (world) => ({ shown: { trainingIds: [await fillLaw(world)] } }) }),
    inOwnWorld({
      input: async (world) => ({ shown: { trainingIds: [await teachInRoom(world)] } }),
    }),
    inOwnWorld({
      input: async (world) => {
        await world.db.update(tables.teamsCompanies).set({ region: "CA" });
        const trainingId = await takeUpLaw(world, "us-harassment-california");

        await get(world, {
          capability: recordTaught,
          sent: {
            at: "Fresno",
            by: "Dana Reyes",
            day: "2026-04-07",
            lawGroups: ["managers"],
            personIds: [world.people.carla.id],
            trainingId,
          },
        });

        return { shown: { trainingIds: [trainingId] } };
      },
    }),
  ],
  readRequired: [
    aboutLaw,
    inRoom,
    theirOwn,
    inOwnWorld({
      input: async (world) => {
        const trainingId = await fillLaw(world);
        await takeUpLaw(world, "us-harassment-illinois");

        await keepByName(world);
        await world.db.update(tables.teamsCompanies).set({ region: "IL" });
        return { trainingId };
      },
    }),
    // Delaware counts the days from somebody's first one.
    inOwnWorld({
      input: async (world) => {
        await world.db.update(tables.teamsCompanies).set({ region: "DE" });
        return { trainingId: await takeUpLaw(world, "us-harassment-connecticut-delaware-maine") };
      },
    }),
    // Another state's course, where the company's own comes around sooner the first time.
    inOwnWorld({
      input: async (world) => {
        await world.db
          .update(tables.teamsCompanies)
          .set({ city: "New York", region: "NY", work: ["food"] });

        const trainingId = await takeUpLaw(world, "us-food-managers");
        await world.db.update(tables.teamsCompanies).set({ city: null, region: "WA" });
        return { trainingId };
      },
    }),
  ],
  readSheets: [inRoom],
  searchMade: [{ input: () => ({ search: "e" }) }, { input: () => ({ search: "sofa" }) }],
  seeCompanyWords: [ninasLaw],
  seeHome: [
    inOwnWorld({ input: (world) => takeUpLaw(world).then(() => ({})) }),
    inOwnWorld({
      input: async (world) => {
        const trainingId = await fillLaw(world);
        await world.db.delete(tables.teamsNotes);

        await world.db
          .update(tables.teamsWorks)
          .set({ dueOn: addDays(new Date(), 2) })
          .where(eq(tables.teamsWorks.trainingId, trainingId));

        return {};
      },
    }),
  ],
  seeLaw: [
    inOwnWorld({
      input: async (world) => {
        await world.db.update(tables.teamsCompanies).set({ region: "WA", work: ["food"] });
        return { cardId: "us-food-managers" };
      },
    }),
    inOwnWorld({
      input: async (world) => {
        await takeUpLaw(world);
        await takeUpLaw(world, "us-harassment-other-states");
        return { cardId: "us-harassment-other-states" };
      },
    }),
    inOwnWorld({
      input: async (world) => {
        await world.db.update(tables.teamsCompanies).set({ region: null });
        return { cardId: YORK };
      },
    }),
  ],
  seeLawChange: [
    aboutLaw,
    inOwnWorld({
      input: async (world) => {
        const trainingId = await fillLaw(world);
        await get(world, { capability: tickDuty, sent: { ...RECEIPT, trainingId } });
        return { trainingId };
      },
    }),
  ],
  seeProgress: [aboutLaw, aboutHours],
  seeTraining: [aboutLaw, aboutHours],
  seeWhatsLeft: [
    inOwnWorld({
      as: "nina",
      input: (world) => beginHours(world).then(({ workId }) => ({ workId })),
    }),
    ninasLaw,
  ],
};
