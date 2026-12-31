import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { db, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signInStaff, staffRequest } from "../_test-utils/requests";
import { POST as postRepair } from "./route";

const TOO_YOUNG = { adultOn: new Date("2099-01-01T00:00:00Z") };

async function repair(userId: string, apply = false) {
  const response = await postRepair(
    staffRequest({ body: { apply, userId }, path: "/staff/birth-year-repair" }),
  );

  return { body: await response.json(), status: response.status };
}

async function person(profile: Partial<typeof tables.profiles.$inferInsert>) {
  const user = await userFixture();
  await db.insert(tables.profiles).values({ ...profile, userId: user.id });
  return user.id;
}

function readAdultDay(userId: string) {
  return db.query.profiles.findFirst({ columns: { adultOn: true }, where: { userId } });
}

describe("birth year repair", () => {
  it("clears a mistyped year only with repair access, and never says what it was", async () => {
    const userId = await person(TOO_YOUNG);
    await signInStaff({ scopes: [STAFF_READ_SCOPE] });

    await expect(repair(userId)).resolves.toStrictEqual({
      body: { status: "preview" },
      status: 200,
    });

    await expect(repair(userId, true)).resolves.toMatchObject({ status: 403 });
    await expect(readAdultDay(userId)).resolves.toStrictEqual(TOO_YOUNG);

    await signInStaff({ scopes: [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE] });

    await expect(repair(userId, true)).resolves.toMatchObject({ body: { status: "cleared" } });
    await expect(readAdultDay(userId)).resolves.toStrictEqual({ adultOn: null });
    await expect(repair(userId, true)).resolves.toMatchObject({ body: { status: "notGiven" } });
  });

  it("keeps the year a published page stands on", async () => {
    const adult = { adultOn: new Date("2020-01-01T00:00:00Z") };
    const userId = await person({ ...adult, publishedAt: new Date("2026-01-01T00:00:00Z") });
    await signInStaff({ scopes: [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE] });

    await expect(repair(userId, true)).resolves.toMatchObject({ body: { status: "published" } });
    await expect(readAdultDay(userId)).resolves.toStrictEqual(adult);
  });
});
