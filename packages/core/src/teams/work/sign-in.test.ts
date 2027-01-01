import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { sheetOf } from "../_test-utils/files-of";
import { openDevice } from "../_test-utils/sign-in";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { playLesson } from "../_test-utils/two-ninas";
import { listEveryProof } from "../data/take-out";
import { signPolicy } from "../required/finish-mine";
import { recordTaught } from "../required/record-taught";
import { finishWaiting } from "./finish-waiting";
import { finishWork } from "./finish-work";
import { giveMissing } from "./give-missing";

type Device = Awaited<ReturnType<typeof openDevice>>;

describe("how somebody was logged in, on the record of a training", () => {
  let world: TeamsWorld;
  let computer: Device;
  let phone: Device;

  beforeEach(async () => {
    world = await makeTeamsWorld();
    computer = await openDevice(world.people.nina.userId, "otp");
    phone = await openDevice(world.people.nina.userId, "google");

    // Used last, so whoever looks for their latest session finds this one.
    await db
      .update(tables.sessions)
      .set({ updatedAt: new Date(Date.now() + MS_PER_DAY) })
      .where(matching.sessions({ signedInWith: "google", userId: world.people.nina.userId }));
  });

  const on = (device: Device): TeamsWorld => ({ ...world, as: (_, run) => device(run) });

  const takeLessons = async (device: Device, indexes: readonly number[]) => {
    for (const index of indexes) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson after another, as somebody takes them.
      await playLesson(on(device), { index, isRight: true, persona: "nina", round: 1 });
    }
  };

  /** What the inspector's page, the spreadsheet and the pages all read. */
  const readRecords = async (trainingId: string, persona: Persona = "nina") => {
    const kept = await world.db.query.teamsProofs.findMany({ where: { trainingId } });
    const ids = new Set(kept.map(({ id }) => id));
    const { proofs } = await get(world, { capability: listEveryProof });

    return proofs
      .filter(({ id, personId }) => ids.has(id) && personId === world.people[persona].id)
      .map(({ signedInWith, source }) => ({ signedInWith, source }));
  };

  const addSituation = async () => {
    const { id: situationId } = foundRow(
      await world.db
        .insert(tables.teamsSituations)
        .values({ channels: ["chat"], language: "en", page: {}, title: "A refund" })
        .returning(),
    );

    await world.db
      .update(tables.teamsTrainings)
      .set({ situationId })
      .where(eq(tables.teamsTrainings.id, world.refunds.trainingId));

    return situationId;
  };

  it("is of the device they finished on, and never the one they used last", async () => {
    await takeLessons(phone, [0]);
    await takeLessons(computer, [1, 2]);

    await expect(readRecords(world.refunds.trainingId)).resolves.toStrictEqual([
      { signedInWith: "otp", source: "here" },
    ]);
  });

  it("is of the device they signed on", async () => {
    const { nina } = world.people;
    const textHash = `policy-${world.organizationId}`;

    await world.db
      .insert(tables.teamsTexts)
      .values({ hash: textHash, kind: "policy", language: "en", words: "Badges stay on" });

    const { id: trainingId } = foundRow(
      await world.db
        .insert(tables.teamsTrainings)
        .values({ policyHash: textHash, state: "ready", title: "Code of conduct" })
        .returning(),
    );

    await world.db
      .insert(tables.teamsAssignments)
      .values({ forEveryone: true, kind: "training", trainingId });

    await db.transaction((tx) =>
      giveMissing(tx, {
        now: new Date(),
        organizationId: world.organizationId,
        personIds: [nina.id],
      }),
    );

    const work = await world.db.query.teamsWorks.findFirst({
      where: { personId: nina.id, trainingId },
    });

    await get(on(computer), {
      as: "nina",
      capability: signPolicy,
      sent: { how: "tap", name: "Nina Park", textHash, workId: work?.id },
    });

    await expect(readRecords(trainingId)).resolves.toStrictEqual([
      { signedInWith: "otp", source: "here" },
    ]);
  });

  it("is nothing for a class somebody else recorded", async () => {
    await world.db.update(tables.teamsCompanies).set({ country: "BR", region: null });

    const { id: trainingId } = foundRow(
      await world.db
        .insert(tables.teamsTrainings)
        .values({ cardId: "br-heights", state: "ready", title: "Trabalho em altura" })
        .returning(),
    );

    const supervisor = await openDevice(world.people.maya.userId, "apple");

    await get(on(supervisor), {
      capability: recordTaught,
      sent: {
        at: "Curitiba",
        by: "Sam Okafor",
        day: "2026-04-07",
        personIds: [world.people.nina.id],
        sheet: sheetOf(world.organizationId),
        trainingId,
      },
    });

    await expect(readRecords(trainingId)).resolves.toStrictEqual([
      { signedInWith: null, source: "inPerson" },
    ]);
  });

  it("stays of the device they took it on when a job finishes it later", async () => {
    const { organizationId, refunds } = world;
    await addSituation();
    await takeLessons(computer, [0, 1, 2]);

    await expect(readRecords(refunds.trainingId)).resolves.toStrictEqual([]);

    await world.db.update(tables.teamsCompanies).set({ callsOn: false, chatsOn: false });
    await finishWaiting({ organizationId });

    await expect(readRecords(refunds.trainingId)).resolves.toStrictEqual([
      { signedInWith: "otp", source: "here" },
    ]);
  });

  it("is of the practice they did last, and nothing when nobody kept it", async () => {
    const { organizationId, people, refunds } = world;
    const situationId = await addSituation();

    const practiceAs = async (persona: "marcus" | "nina", signedInWith: string | null) => {
      const workId = refunds.workOf(persona);

      await world.db
        .insert(tables.practiceRuns)
        .values({
          channel: "chat",
          endedAt: new Date(),
          ending: "theyLeft",
          page: {},
          result: { counts: true },
          signedInWith,
          situationId,
          userId: people[persona].userId,
          workId,
        });

      await db.transaction((tx) =>
        finishWork(tx, { facts: { practiced: true }, now: new Date(), organizationId, workId }),
      );
    };

    await takeLessons(phone, [0, 1, 2]);
    await practiceAs("nina", "otp");

    await expect(readRecords(refunds.trainingId)).resolves.toStrictEqual([
      { signedInWith: "otp", source: "here" },
    ]);

    await openDevice(people.marcus.userId, "google");

    for (const index of [0, 1, 2]) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson after another.
      await playLesson(world, { index, isRight: true, persona: "marcus", round: 1 });
    }

    await practiceAs("marcus", null);

    await expect(readRecords(refunds.trainingId, "marcus")).resolves.toStrictEqual([
      { signedInWith: null, source: "here" },
    ]);
  });
});
