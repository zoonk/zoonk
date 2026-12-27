import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { askSchool } from "../access/run-school-capability";
import { readSchoolFacts } from "../access/school-facts";
import { findAiPayment } from "../ai/ai-payment";
import { findPayment } from "../content/content-payment";
import { seeContract } from "../plans/see-contract";
import { type OpenSchoolInput, openSchool } from "../schools/open-school";

type Way = "alone" | "typed" | "university";

/** Each opens in a country with no official list, so nobody else's school is in the way. */
function toInput(way: Way): OpenSchoolInput {
  const shared = { key: randomUUID(), name: "Quill", place: "PT", timeZone: "Europe/Lisbon" };

  return way === "alone"
    ? { ...shared, from: "alone" }
    : { ...shared, from: "typed", isUniversity: way === "university", town: "Alder" };
}

async function open(way: Way): Promise<string> {
  const answer = await openSchool(toInput(way));

  if (answer.status !== "opened") {
    throw new Error(answer.status);
  }

  return answer.schoolId;
}

/** Whose amounts a school spends, for new content and for AI, with the pots they're part of. */
async function readSpending(schoolId: string) {
  const school = foundRow(await readSchoolFacts(schoolId));
  const now = new Date("2033-05-05T12:00:00Z");

  const [content, ai] = await Promise.all([
    findPayment({ now, piece: "ownLesson", school }),
    findAiPayment({ now, school }),
  ]);

  return { ai, content: content && { limits: content.limits, payer: content.payer } };
}

function endTrial(schoolId: string) {
  const over = new Date(Date.now() - 3 * MS_PER_DAY);

  return Promise.all([
    db
      .update(tables.subscriptions)
      .set({ periodEnd: over })
      .where(eq(tables.subscriptions.referenceId, schoolId)),
    db
      .update(tables.organizationContracts)
      .set({ endsOn: parseIsoDay(getIsoDay({ now: over, timeZone: "UTC" })) })
      .where(eq(tables.organizationContracts.organizationId, schoolId)),
  ]);
}

describe("the one trial of whoever opens schools", () => {
  beforeEach(async () => {
    await signInToSchool(await userFixture());
  });

  it("is spent by every school they open, at the same moment or later", async () => {
    const atOnce = await Promise.all([open("typed"), open("alone"), open("university")]);
    const schoolIds = [...atOnce, await open("alone")];
    const [first, ...others] = await Promise.all(schoolIds.map((id) => readSpending(id)));

    expect(first?.content?.limits.length).toBeGreaterThan(1);
    expect(first?.ai).toMatchObject({ limits: [{}, {}], payer: "trial" });

    for (const other of others) {
      expect(other).toStrictEqual(first);
    }

    // Someone else has their own.
    await signInToSchool(await userFixture());
    const theirs = await readSpending(await open("alone"));

    expect(theirs.ai.planId).not.toBe(first?.ai.planId);
    expect(theirs.content).not.toStrictEqual(first?.content);
  });

  it("isn't started again by a school opened once it's over, which reads and asks for a plan", async () => {
    await endTrial(await open("alone"));
    const schoolId = await open("typed");

    await expect(readSchoolFacts(schoolId)).resolves.toMatchObject({ plan: { state: "readOnly" } });
    await expect(readSpending(schoolId)).resolves.toMatchObject({ content: null });

    await expect(askSchool(seeContract, { schoolId })).resolves.toMatchObject({
      data: { hadNoDays: true, offers: [{}, {}] },
    });
  });

  it("begins with each way to open a school, and one without a plan is still held to its amounts", async () => {
    for (const way of ["alone", "typed", "university"] as const) {
      // oxlint-disable-next-line no-await-in-loop -- Each is somebody else's.
      await signInToSchool(await userFixture());
      // oxlint-disable-next-line no-await-in-loop -- As above.
      const facts = await readSchoolFacts(await open(way));

      expect(facts?.plan).toMatchObject({
        isTrial: true,
        state: "active",
        subscriptionId: expect.any(String),
      });
    }

    const { schoolId } = await makeOneSchool({ contract: null });
    const { ai, content } = await readSpending(schoolId);

    expect(content).toBeNull();
    expect(ai).toMatchObject({ limits: [{}, {}], payer: "trial" });
  });
});
