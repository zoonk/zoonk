import { eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { addDays } from "@zoonk/utils/calendar-day";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { signUploadPlaces } from "../../_test-utils/blob-uploads";
import { iconNamed } from "../../library/icons/_test-utils/icon-named";
import { anEmail } from "../_test-utils/an-email";
import { makeFullWorld } from "../_test-utils/full/full-world";
import { READS } from "../_test-utils/operations";
import { signedInAs } from "../_test-utils/sign-in";
import { type Persona, type TeamsWorld, makeCompany } from "../_test-utils/teams-world";
import { getMyCompanies } from "../company/my-companies";
import { closeLastDays } from "../today/company-day";
import { readToday } from "./_utils/read-today";

/** Every test adds to the one library of pictures there is, so what this one offers a company is its own. */
const PICTURES = vi.hoisted(() => [`harbor ${crypto.randomUUID()}`, `kite ${crypto.randomUUID()}`]);

vi.mock("@zoonk/ai/tasks/drawn-lesson/library-pictures", () => ({
  LIBRARY_PICTURES: new Set(PICTURES),
}));

const A_WEDNESDAY = new Date("2026-12-16T15:00:00Z");

const stop = () => vi.useFakeTimers({ now: A_WEDNESDAY, toFake: ["Date"] });

/** What each read answers to everybody who may ask it. */
async function readAll(world: TeamsWorld) {
  const answers = new Map<string, unknown>();

  for (const { ask, input, name, who } of READS) {
    for (const persona of who(world)) {
      // oxlint-disable-next-line no-await-in-loop -- One company, asked by one person after another.
      const answer = await ask(world, persona, await input(world, persona));
      answers.set(`${name} as ${persona}`, answer);
    }
  }

  return answers;
}

/** Each answers a new place for a file every time. */
const NEW_EVERY_TIME = new Set(["openDocumentUpload", "openNotePhoto"]);

/** What somebody was asked, kept or checked is handed on once, by whatever settles the company first. */
const HANDED_ON: Partial<Record<Persona, readonly string[]>> = {
  noah: ["listNotes", "seeFirstMonth", "seeHome", "seeToday"],
};

/** It shows which laws Zoonk teaches, and other files write those courses meanwhile. */
const OURS = "readLawList";

const names = READS.map(({ name }) => name).filter(
  (name) => !NEW_EVERY_TIME.has(name) && name !== OURS,
);

describe.each(["noah", "maya"] as const)(
  "the last day of %s, before our job ends it",
  (persona) => {
    let before: ReadonlyMap<string, unknown>;
    let after: ReadonlyMap<string, unknown>;

    beforeAll(async () => {
      stop();
      signUploadPlaces();
      await Promise.all(PICTURES.map((name) => iconNamed(name)));
      const world = await makeFullWorld();
      const { today } = await readToday(world.db, new Date());

      await world.db
        .update(tables.teamsPeople)
        .set({ leavesOn: addDays(today, -1) })
        .where(eq(tables.teamsPeople.id, world.people[persona].id));

      before = await readAll(world);
      await closeLastDays({ now: new Date(), organizationId: world.organizationId });
      after = await readAll(world);
    }, 60_000);

    beforeEach(stop);

    it.each(names.filter((name) => !HANDED_ON[persona]?.includes(name)))(
      "reads the same already in %s",
      (name) => {
        const of = (answers: ReadonlyMap<string, unknown>) =>
          Object.fromEntries([...answers].filter(([key]) => key.startsWith(`${name} as `)));

        expect(of(before)).toStrictEqual(of(after));
      },
    );
  },
);

describe("a first day ahead", () => {
  it("says somebody's first day the evening before it, though it's that day already in UTC", async () => {
    vi.useFakeTimers({ now: new Date("2027-04-10T01:00:00Z"), toFake: ["Date"] });
    const { db: client } = await makeCompany({ timeZone: "America/New_York" });
    const { id: userId } = await userFixture();
    const firstDay = new Date("2027-04-10");

    await client
      .insert(tables.teamsPeople)
      .values({ approvedAt: new Date(), email: anEmail(), firstDay, name: "Kim", userId });

    await expect(signedInAs(userId, () => getMyCompanies())).resolves.toMatchObject({
      waiting: [{ waitsFor: { day: firstDay, for: "day" } }],
    });
  });
});
