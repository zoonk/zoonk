import { randomUUID } from "node:crypto";
import { sendToDoor } from "@/_test-utils/school-door";
import { GET as openMessageFile } from "@/app/v1/schools/message-files/[deliveryId]/[which]/route";
import { POST as readAloud } from "@/app/v1/schools/message-voices/route";
import { CAPABILITY_CASES } from "@zoonk/core/schools/_test-utils/capability-cases";
import { type SchoolWorld, makeSchoolWorld } from "@zoonk/core/schools/_test-utils/school-world";
import { workInSchool } from "@zoonk/core/schools/access/work-in-school";
import { PHONE_OPERATIONS } from "@zoonk/core/schools/phone/run-phone-operation";
import { makeDeliveryLink } from "@zoonk/core/schools/sessions/delivery-link";
import { MESSAGE_LINK_HEADER } from "@zoonk/core/schools/sessions/message-link-header";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => new Map()),
  headers: vi.fn(async () => new Headers()),
}));

/** Written by hand, never from the code: a new operation isn't a link's until somebody adds it here too. */
const OPEN = [
  "answerMessage",
  "bookMeeting",
  "openMessage",
  "seeMeetingTimes",
  "seeMessage",
  "stopMessages",
];

const LINK_DAYS = 31;

describe("a message's link at the phones' door", { timeout: 60_000 }, () => {
  let world: SchoolWorld;

  /** As the app sends it, with the mother's own session beside it, which must open nothing more. */
  const send = (name: string, input: unknown, link = world.link) =>
    world.as("motherByPhone", async () => {
      const session = await headers();
      const both = new Headers(session);
      both.set(MESSAGE_LINK_HEADER, link);
      vi.mocked(headers).mockResolvedValue(both);
      return sendToDoor(name, { input, key: randomUUID(), link });
    });

  beforeEach(async () => {
    world = await makeSchoolWorld();
  }, 60_000);

  it("opens these by name and nothing else, whatever session comes with it", async () => {
    const tried = [];

    for (const { name } of PHONE_OPERATIONS) {
      const input = CAPABILITY_CASES[name]?.input(world.home, world) ?? {};
      // oxlint-disable-next-line no-await-in-loop -- One may stop the address, which the next would find stopped.
      const { status } = await send(name, input);
      tried.push({ isClosed: status === 404, name });
    }

    expect(
      tried
        .filter(({ isClosed }) => !isClosed)
        .map(({ name }) => name)
        .toSorted(),
    ).toStrictEqual(OPEN);
  });

  it("opens no file and no recording by the session beside it", async () => {
    const { deliveryId, link } = world;

    const statuses = await world.as("motherByPhone", async () => {
      const both = new Headers(await headers());
      both.set(MESSAGE_LINK_HEADER, link);
      vi.mocked(headers).mockResolvedValue(both);

      const answers = await Promise.all([
        openMessageFile(
          new NextRequest("http://localhost/v1/schools/message-files", { headers: both }),
          { params: Promise.resolve({ deliveryId, which: "said" }) },
        ),
        readAloud(
          new NextRequest("http://localhost/v1/schools/message-voices", {
            body: JSON.stringify({ deliveryId }),
            headers: both,
            method: "POST",
          }),
        ),
      ]);

      return answers.map(({ status }) => status);
    });

    expect(statuses).toStrictEqual([404, 404]);
  });

  it("is about its own message, whichever one the request names", async () => {
    const own = await send("seeMessage", { deliveryId: world.deliveryId });
    const named = await send("seeMessage", { deliveryId: randomUUID() });

    expect(own.status).toBe(200);
    expect(named).toStrictEqual(own);
    // The answer never says the key back.
    expect(JSON.stringify(own.body)).not.toContain(world.link);
  });

  it("says when it's too old or stopped, and is just not there when nobody signed it", async () => {
    const { deliveryId, home, link } = world;
    const now = new Date(Date.now() - LINK_DAYS * MS_PER_DAY);
    const old = makeDeliveryLink({ deliveryId, now, schoolId: home.schoolId, way: 0 });
    const ended = { body: { error: { details: { reason: "linkEnded" } } }, status: 409 };
    const madeUp = [`${link.slice(0, -2)}AA`, "made-up", "", "a".repeat(5000)];

    await expect(send("seeMessage", { deliveryId }, old)).resolves.toMatchObject(ended);

    for (const one of madeUp) {
      // oxlint-disable-next-line no-await-in-loop -- Each is read against the same mocked request.
      const answer = await send("seeMessage", { deliveryId }, one);

      expect(answer.status).toBe(404);
      expect(one === "" || !JSON.stringify(answer.body).includes(one)).toBe(true);
    }

    // Stopped from here, it reads nothing, and the one thing left is to turn it back on.
    await expect(send("stopMessages", { deliveryId, stops: true })).resolves.toMatchObject({
      status: 200,
    });

    await expect(send("seeMessage", { deliveryId })).resolves.toMatchObject(ended);

    await expect(send("stopMessages", { deliveryId, stops: false })).resolves.toMatchObject({
      status: 200,
    });

    await expect(send("seeMessage", { deliveryId })).resolves.toMatchObject({ status: 200 });

    // The school took the address out: it may never have been theirs.
    await workInSchool(home.schoolId, ({ db }) => db.contact.deleteMany());

    await expect(send("seeMessage", { deliveryId })).resolves.toMatchObject({ status: 404 });
  });
});
