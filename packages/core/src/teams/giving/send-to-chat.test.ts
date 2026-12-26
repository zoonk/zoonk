import { foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { addReadySituation } from "../../practice/situations";
import { ask, get } from "../_test-utils/ask-teams";
import { writeOurTrainings } from "../_test-utils/our-trainings";
import { signedInAs } from "../_test-utils/sign-in";
import { makeCompany, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeTeams, readTeams } from "../access/run-teams-capability";
import { give } from "./give";
import { seeChat, sendToChat } from "./send-to-chat";

const YORK = "us-harassment-new-york";

async function openAlone() {
  const [{ address: company, db }, { id: userId }] = await Promise.all([
    makeCompany(),
    userFixture(),
  ]);

  const { id: personId } = foundRow(
    await db
      .insert(tables.teamsPeople)
      .values({
        approvedAt: new Date(),
        email: "ana@ipe.example",
        name: "Ana Souza",
        role: "owns",
        userId,
      })
      .returning(),
  );

  await db.insert(tables.teamsStays).values({ fromDay: new Date("2026-03-02"), personId });
  const asOwner = <T>(run: () => Promise<T>) => signedInAs(userId, run);

  const added = await asOwner(() =>
    changeTeams(addReadySituation, { company, input: { readyId: "hard-feedback" } }),
  );

  const what = {
    kind: "situation" as const,
    situationId: added.status === "ready" ? added.data.situationId : "",
  };

  return {
    asOwner,
    company,
    db,
    listGiven: () => db.query.teamsAssignments.findMany({ with: { targets: true } }),
    send: () =>
      asOwner(() =>
        changeTeams(sendToChat, { company, input: { maxPeople: 7, teamName: "Team", what } }),
      ),
    what,
  };
}

describe("sending something to a group chat", () => {
  it("makes one team and gives once, however many presses arrive together", async () => {
    const { asOwner, company, db, listGiven, send } = await openAlone();

    await expect(asOwner(() => readTeams(seeChat, { company, input: {} }))).resolves.toStrictEqual({
      data: { isOpen: true },
      status: "ready",
    });

    const answers = await Promise.all([send(), send(), send()]);
    const groups = await db.query.teamsGroups.findMany();

    expect(answers).toMatchObject([{ status: "ready" }, { status: "ready" }, { status: "ready" }]);
    expect(groups.map(({ name }) => name)).toStrictEqual(["Team"]);

    await expect(listGiven()).resolves.toMatchObject([
      { forEveryone: false, targets: [{ groupId: groups[0]?.id }], whoeverJoins: true },
    ]);
  });

  it("still gives whoever joins what the team was given before for its people alone", async () => {
    const { asOwner, company, db, listGiven, send, what } = await openAlone();

    const { id: groupId } = foundRow(
      await db.insert(tables.teamsGroups).values({ name: "Shop" }).returning(),
    );

    await asOwner(() =>
      changeTeams(give, {
        company,
        input: {
          by: null,
          everyMonths: null,
          to: { groupIds: [groupId], kind: "some" },
          what,
          whoeverJoins: false,
        },
      }),
    );

    await send();
    await send();
    const given = await listGiven();

    expect(given).toHaveLength(2);
    expect(given.filter(({ whoeverJoins }) => whoeverJoins)).toHaveLength(1);
  });

  it("gives a law's course as often as its law asks, since nobody is asked there", async () => {
    await writeOurTrainings(YORK);
    const { asOwner, company, db, listGiven } = await openAlone();

    const { id: trainingId } = foundRow(
      await db
        .insert(tables.teamsTrainings)
        .values({ cardId: YORK, state: "ready", title: "Harassment at work" })
        .returning(),
    );

    const what = { kind: "training" as const, trainingId };

    await expect(
      asOwner(() =>
        changeTeams(sendToChat, { company, input: { maxPeople: 7, teamName: "Team", what } }),
      ),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(listGiven()).resolves.toMatchObject([{ everyMonths: 12, trainingId }]);
  });

  it("never picks a team for a company with several", async () => {
    const world = await makeTeamsWorld();
    const { refunds } = world;
    const before = await world.db.$count(tables.teamsAssignments);

    await expect(get(world, { capability: seeChat })).resolves.toStrictEqual({ isOpen: false });

    await expect(
      ask(world, {
        capability: sendToChat,
        sent: {
          maxPeople: 7,
          teamName: "Team",
          what: { kind: "training", trainingId: refunds.trainingId },
        },
      }),
    ).resolves.toStrictEqual({ reason: "severalTeams", status: "refused" });

    await expect(world.db.$count(tables.teamsAssignments)).resolves.toBe(before);
  });
});
