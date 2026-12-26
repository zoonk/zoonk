import { type Filter, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { innerTeams } from "../_test-utils/capabilities";
import { makeGermanWorld } from "../_test-utils/german-world";
import { type TeamsWorld } from "../_test-utils/teams-world";
import { give } from "../giving/give";
import { previewGiving } from "../giving/preview-giving";
import { startedListOutput } from "../joining/_utils/dropped-list";
import { addPastTraining, readPastTraining } from "../proof/past-training";
import { readCertificate } from "../proof/read-certificate";
import { renew } from "../today/company-day";
import { readRequired } from "./read-required";
import { recordTaught } from "./record-taught";

const UNDER_18 = "germany-under-18";
const CLASS = { at: "Werkstatt", by: "Jürgen Albrecht" };

/** Germany wants it again every 12 months of everybody, and every 6 of whoever is under 18. */
describe("somebody under 18 in a law that asks more often of them", () => {
  let world: TeamsWorld;
  let trainingId: string;

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2026-04-08T15:00:00.000Z"), toFake: ["Date"] });
    ({ trainingId, world } = await makeGermanWorld());
  });

  const teach = (day: string, young?: string[]) =>
    get(world, {
      capability: recordTaught,
      sent: {
        ...CLASS,
        day,
        personIds: [world.people.carla.id, world.people.elena.id],
        ...(young && { ticked: [{ id: UNDER_18, personIds: young }] }),
        trainingId,
      },
    });

  async function readEnd(personId: string) {
    const proof = await world.db.query.teamsProofs.findFirst({
      orderBy: { doneOn: "desc" },
      where: { personId, trainingId } satisfies Filter<"teamsProofs">,
    });

    return proof?.validUntil && toIsoDay(proof.validUntil);
  }

  it("has a record good for as long as the law says of them, until the company says they aren't", async () => {
    const { carla, elena } = world.people;
    await teach("2026-04-07", [carla.id]);

    await expect(readEnd(carla.id)).resolves.toBe("2026-10-07");
    await expect(readEnd(elena.id)).resolves.toBe("2027-04-07");

    const taught = await Promise.all(
      [carla, elena].map(async ({ id }) => {
        const proof = await world.db.query.teamsProofs.findFirst({
          where: { personId: id, trainingId } satisfies Filter<"teamsProofs">,
        });

        return readCertificate(proof?.code ?? "").then((certificate) => certificate?.topics ?? []);
      }),
    );

    const [hers = [], most = []] = taught;

    expect(most.length).toBeGreaterThan(0);
    expect(hers.slice(0, most.length)).toStrictEqual(most);
    expect(hers).toHaveLength(most.length + 1);

    vi.setSystemTime(new Date("2026-09-20T15:00:00.000Z"));

    await renew({
      now: new Date(),
      organizationId: world.organizationId,
      personIds: [carla.id, elena.id],
    });

    const open = await world.db.query.teamsWorks.findMany({
      columns: { dueOn: true, personId: true },
      where: { doneOn: { isNull: true }, trainingId } satisfies Filter<"teamsWorks">,
    });

    expect(open).toStrictEqual([{ dueOn: new Date("2026-10-07"), personId: carla.id }]);

    // Nobody asked, so she's still who they said she is.
    await teach("2026-09-15");

    await expect(readEnd(carla.id)).resolves.toBe("2027-03-15");

    await teach("2026-09-18", []);

    await expect(readEnd(carla.id)).resolves.toBe("2027-09-18");
  });

  it("is said once, when it's given, and is there at the next question", async () => {
    const { carla, elena } = world.people;
    const what = { kind: "training" as const, trainingId };

    await world.db
      .insert(tables.teamsEditions)
      .values({
        courseId: world.refunds.courseId,
        language: "en",
        readyAt: new Date(),
        trainingId,
      });

    const to = { kind: "some" as const, personIds: [carla.id, elena.id] };

    await get(world, {
      capability: give,
      sent: {
        by: null,
        ticked: [{ id: UNDER_18, personIds: [elena.id] }],
        to,
        what,
        whoeverJoins: false,
      },
    });

    const said = [{ id: UNDER_18, people: [{ id: elena.id, name: expect.any(String) }] }];

    await expect(
      get(world, { capability: previewGiving, sent: { to, what } }),
    ).resolves.toMatchObject({ saidGroups: said });

    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({ lawGiving: { asked: [{ id: UNDER_18 }] }, saidGroups: said });
  });

  it("is asked of whoever is on a list of old training for it, before their records are written", async () => {
    const { carla, elena } = world.people;

    const { id: listId } = startedListOutput.parse(
      await get(world, {
        capability: innerTeams("startPastTraining"),
        sent: {
          fileName: "2026.xlsx",
          sheets: [
            {
              name: null,
              rows: [
                ["Name", "Unterweisung 2026"],
                ["Carla Mendes", "12.01.2026"],
                ["Elena Petrova", "12.01.2026"],
              ],
            },
          ],
        },
      }),
    );

    const { asked, kinds } = await get(world, { capability: readPastTraining, sent: { listId } });
    const [kind] = kinds;

    expect(kind?.suggestedId).toBe(trainingId);
    expect(asked).toMatchObject([{ groups: [{ id: UNDER_18 }], placeId: trainingId }]);

    await get(world, {
      capability: addPastTraining,
      sent: {
        listId,
        places: { [kind?.key ?? ""]: trainingId },
        ticked: [{ id: UNDER_18, personIds: [carla.id] }],
      },
    });

    await expect(readEnd(carla.id)).resolves.toBe("2026-07-12");
    await expect(readEnd(elena.id)).resolves.toBe("2027-01-12");
  });
});
