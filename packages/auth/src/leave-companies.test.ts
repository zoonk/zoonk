import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { expect, it } from "vitest";
import { registerCompanyLeaver } from "./company-leaver";
import { leaveCompanies } from "./leave-companies";

test("never stops the write that deletes an account, and undoes alone what it couldn't finish", async () => {
  const user = await userFixture({ name: "Ada" });
  const rename = (name: string) => ({ name });

  registerCompanyLeaver(async (tx, userId) => {
    await tx.update(tables.users).set(rename("Half done")).where(eq(tables.users.id, userId));
    throw new Error("The company couldn't be handed over");
  });

  await db.transaction(async (tx) => {
    await leaveCompanies(tx, user.id);

    await tx.update(tables.users).set({ emailVerified: true }).where(eq(tables.users.id, user.id));
  });

  await expect(db.query.users.findFirst({ where: { id: user.id } })).resolves.toMatchObject({
    emailVerified: true,
    name: "Ada",
  });
});
