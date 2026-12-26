import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR, MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { actWhileHeld } from "../_test-utils/act-while";
import { signedInAs } from "../_test-utils/sign-in";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeTeams } from "../access/run-teams-capability";
import { getMyCompanies } from "../company/my-companies";
import { listDueMessages, takeMessage } from "../messages/send-messages";
import { joinWithLink } from "./ask-to-join";
import { makeJoinLink } from "./join-links";

/** A Saturday, three in the morning where the company is. */
const NIGHT = new Date("2026-06-06T07:00:00Z");

async function openDoor() {
  const world = await makeTeamsWorld();

  const made = await world.as("maya", () =>
    changeTeams(makeJoinLink, { company: world.address, input: { maxPeople: 20 } }),
  );

  if (made.status !== "ready") {
    throw new Error(`No link: ${made.status}`);
  }

  const token = made.data.path.slice("/j/".length);

  const askAs = async (name: string) => {
    const { id } = await userFixture({ name });
    await signedInAs(id, () => joinWithLink({ locale: "en", name, token }));
    return id;
  };

  return { askAs, world };
}

/** What our run of this moment sends to its owner. */
async function send({ organizationId }: TeamsWorld) {
  const now = new Date();
  const due = await listDueMessages(now, organizationId);
  const taken = await Promise.all(due.map((id) => takeMessage({ id, now })));

  return taken.flatMap((message) =>
    message?.kind === "asked" && message.personName === "Victor Hale" ? [message.facts.names] : [],
  );
}

const readWaiting = (userId: string) =>
  signedInAs(userId, async () => (await getMyCompanies())?.waiting.map((one) => one.waitsFor));

describe("somebody at the door", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NIGHT, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is told of at once, at any hour, and whoever comes within the hour waits for one more message", async () => {
    const { askAs, world } = await openDoor();
    // Somebody waited from before, with nothing on its way.
    const first = await askAs("Ana");

    const job = await db.query.followUps.findFirst({ where: { userId: first } });

    expect(job?.input).toStrictEqual({ job: "sendMessages", organizationId: world.organizationId });

    await expect(send(world)).resolves.toStrictEqual([["Grace Osei", "Ana"]]);

    vi.setSystemTime(NIGHT.getTime() + MS_PER_MINUTE);
    await Promise.all([askAs("Bea"), askAs("Caio")]);

    await expect(send(world)).resolves.toStrictEqual([]);

    vi.setSystemTime(NIGHT.getTime() + MS_PER_HOUR);
    const [later, ...others] = await send(world);

    expect(others).toStrictEqual([]);
    expect(later?.toSorted()).toStrictEqual(["Ana", "Bea", "Caio", "Grace Osei"]);

    vi.setSystemTime(NIGHT.getTime() + 3 * MS_PER_HOUR);
    await askAs("Dan");

    await expect(send(world)).resolves.toHaveLength(1);
  });

  it("reads that we told them only once the message about them left", async () => {
    const { askAs, world } = await openDoor();
    const ana = await askAs("Ana");

    await expect(readWaiting(ana)).resolves.toStrictEqual([{ for: "yes", isTold: false }]);

    await send(world);

    await expect(readWaiting(ana)).resolves.toStrictEqual([{ for: "yes", isTold: true }]);

    vi.setSystemTime(NIGHT.getTime() + MS_PER_MINUTE);
    const bea = await askAs("Bea");

    await expect(readWaiting(bea)).resolves.toStrictEqual([{ for: "yes", isTold: false }]);
  });

  it("gets a message of their own when the one before is leaving without their name", async () => {
    const { askAs, world } = await openDoor();
    await askAs("Ana");

    await actWhileHeld(() => askAs("Bea"), {
      lock: async (tx) => {
        await tx
          .update(tables.teamsMessages)
          .set({ sentAt: NIGHT })
          .where(eq(tables.teamsMessages.organizationId, world.organizationId));
      },
    });

    vi.setSystemTime(NIGHT.getTime() + MS_PER_HOUR);

    await expect(send(world)).resolves.toStrictEqual([["Grace Osei", "Ana", "Bea"]]);
  });
});
