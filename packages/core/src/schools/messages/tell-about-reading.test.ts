import { eq, foundRow, tables } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { seeAiSettings } from "../ai/ai-settings";
import { type FakeChannel, makeFakeChannel } from "./_test-utils/fake-channel";
import { runSchoolWork } from "./_test-utils/run-school-work";
import { getReadingNotice } from "./family-words/reading-notice";
import { tellAboutReading } from "./tell-about-reading";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("./channels/open-channels", () => ({ openChannels: () => channels.open }));

/** A school day at ten in the morning. */
const MORNING = new Date("2026-09-08T15:00:00Z");

describe("telling families that a device may listen", { timeout: 60_000 }, () => {
  let world: SchoolWorld;
  let mail: FakeChannel;

  const seeSettings = () =>
    world.as("principal", () => askSchool(seeAiSettings, { schoolId: world.home.schoolId }));

  beforeAll(async () => {
    forbidAi();
    vi.useFakeTimers({ now: MORNING, toFake: ["Date"] });
    world = await makeSchoolWorld();
    mail = makeFakeChannel("email");
    channels.open = new Map([["email", mail.channel]]);
  }, 60_000);

  it("reaches each family once in its own language, whoever presses it too, with words no model wrote", async () => {
    const { personId, schoolId } = world.home;

    await workInSchool(schoolId, async ({ db }) => {
      const { adultId } = foundRow(
        await db.query.guardians.findFirst({ where: { childId: personId, relation: "mother" } }),
      );

      await db
        .update(tables.contacts)
        .set({ language: "pt" })
        .where(eq(tables.contacts.personId, adultId));
    });

    await expect(seeSettings()).resolves.toMatchObject({
      data: { mayTellFamilies: true, toldAboutReading: null },
    });

    const press = (who: "coordinator" | "principal") =>
      world.as(who, () => changeSchool(tellAboutReading, { schoolId }));

    // Two people on two screens, at the same moment.
    const both = await Promise.all([press("principal"), press("coordinator")]);

    expect(both.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);
    await expect(press("principal")).resolves.toMatchObject({ reason: "alreadyTold" });

    // Past the minute it can still be taken back in.
    vi.setSystemTime(Date.now() + 120_000);

    await expect(runSchoolWork(schoolId)).resolves.toMatchObject({ died: [] });

    const toMother = mail.to(world.accounts.mother.email.toLowerCase());

    expect(toMother).toHaveLength(1);
    expect(JSON.stringify(toMother)).toContain(getReadingNotice("pt")[0]?.slice(0, 30));

    await expect(seeSettings()).resolves.toMatchObject({
      data: { toldAboutReading: MORNING.toISOString() },
    });
  });
});
