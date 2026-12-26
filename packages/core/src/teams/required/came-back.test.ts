import { foundRow, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { startPaying } from "../_test-utils/paying-team";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { approvePeople } from "../joining/answer-people";
import { joinWithLink } from "../joining/ask-to-join";
import { makeJoinLink } from "../joining/join-links";
import { seeToday } from "../today/see-today";
import { seeWhatsLeft, signPolicy } from "./finish-mine";

const LAST_YEAR = new Date("2026-01-08");

describe("somebody who left and joined again", () => {
  it("signs what the company says now, as themselves, and what they signed before stays as it was", async () => {
    const world = await makeTeamsWorld({ hasOwnThings: true });
    const { db, groupId, people, refunds } = world;
    await startPaying(world);

    const before = foundRow(
      await db
        .insert(tables.teamsWorks)
        .values({
          assignmentId: refunds.assignmentId,
          doneOn: LAST_YEAR,
          kind: "training",
          personId: people.former.id,
          signature: {
            policy: { name: "Paula Reyes", on: "2026-01-08", textHash: "an older one" },
          },
          trainingId: refunds.trainingId,
        })
        .returning(),
    );

    const { path } = await get(world, {
      capability: makeJoinLink,
      sent: { groupId: groupId("Support"), maxPeople: 5 },
    });

    await world.as("former", () =>
      joinWithLink({ locale: "en", name: "Paula Reyes", token: path.slice("/j/".length) }),
    );

    const rows = await db.query.teamsPeople.findMany({
      where: { leftOn: { isNull: true }, userId: people.former.userId },
    });

    const { id: personId } = foundRow(rows[0]);

    expect(personId).not.toBe(people.former.id);

    await get(world, { capability: approvePeople, sent: { personIds: [personId] } });

    const work = foundRow(
      await db.query.teamsWorks.findFirst({ where: { personId, trainingId: refunds.trainingId } }),
    );

    const mine = { as: "former", sent: { workId: work.id } } as const;
    const left = await get(world, { ...mine, capability: seeWhatsLeft });

    expect(left).toMatchObject({
      isDone: false,
      name: "Paula Reyes",
      policy: { hash: "how-we-refund", language: "en" },
      trainingId: refunds.trainingId,
    });

    expect(left.waitsFor).toContain("signature");

    const sign = { how: "tap", name: left.name, textHash: left.policy?.hash };

    await expect(
      ask(world, { as: "former", capability: signPolicy, sent: { ...sign, workId: before.id } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      ask(world, { as: "nina", capability: signPolicy, sent: { ...sign, workId: work.id } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      ask(world, { as: "former", capability: signPolicy, sent: { ...sign, workId: work.id } }),
    ).resolves.toStrictEqual({ data: { isDone: false }, status: "ready" });

    const after = await get(world, { ...mine, capability: seeWhatsLeft });

    expect(after.waitsFor).not.toContain("signature");

    const signed = await db.query.teamsWorks.findMany({
      columns: { id: true, signature: true },
      orderBy: { id: "asc" },
      where: { id: { in: [before.id, work.id] } },
    });

    expect(signed).toMatchObject([
      { id: before.id, signature: before.signature },
      {
        id: work.id,
        signature: { policy: { how: "tap", name: "Paula Reyes", textHash: "how-we-refund" } },
      },
    ]);

    const { open } = await get(world, { as: "former", capability: seeToday });

    expect(open.map(({ id }) => id)).toContain(work.id);
  });
});
