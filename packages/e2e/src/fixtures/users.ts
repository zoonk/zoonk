import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { db, foundRow, tables } from "@zoonk/db";
import { userProgressFixture } from "@zoonk/testing/fixtures/progress";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { getString } from "@zoonk/utils/json";
import { uniqueTag } from "../unique-tag";
import { getAiOrganization } from "./orgs";

export type E2EUser = {
  email: string;
  id: string;
  password: string;
  storageState: Awaited<ReturnType<Awaited<ReturnType<typeof request.newContext>>["storageState"]>>;
};

type CreateE2EUserOptions = {
  orgRole?: "admin" | "member" | "owner";
  withProgress?: boolean;
  withSubscription?: boolean;
};

export async function createE2EUser(
  baseURL: string,
  options?: CreateE2EUserOptions,
): Promise<E2EUser> {
  const uniqueId = uniqueTag();
  const email = `e2e-${uniqueId}@zoonk.test`;
  const password = "password123";
  const name = `E2E User ${uniqueId}`;

  const signupContext = await request.newContext({ baseURL });

  const signupResponse = await signupContext.post("/api/auth/sign-up/email", {
    data: { email, name, password, username: `e2e_${uniqueId}` },
  });

  if (!signupResponse.ok()) {
    const body = await signupResponse.text();
    await signupContext.dispose();
    throw new Error(`Sign-up failed for ${email}: ${signupResponse.status()} - ${body}`);
  }

  const user = foundRow(await db.query.users.findFirst({ where: { email } }));

  if (options?.orgRole) {
    const org = await getAiOrganization();

    await db
      .insert(tables.members)
      .values({ id: randomUUID(), organizationId: org.id, role: options.orgRole, userId: user.id });
  }

  if (options?.withSubscription) {
    await subscriptionFixture({
      id: randomUUID(),
      provider: "stripe",
      referenceId: user.id,
      stripeCustomerId: `cus_e2e_${uniqueId}`,
      stripeSubscriptionId: `sub_e2e_${uniqueId}`,
    });
  }

  if (options?.withProgress) {
    await userProgressFixture({ currentEnergy: 75, totalBrainPower: 15_000n, userId: user.id });
  }

  const storageState = await signupContext.storageState();
  await signupContext.dispose();

  return { email, id: user.id, password, storageState };
}

export async function generateOneTimeToken(baseURL: string, user: E2EUser): Promise<string> {
  const ctx = await request.newContext({ baseURL, storageState: user.storageState });

  const response = await ctx.get("/api/auth/one-time-token/generate");

  if (!response.ok()) {
    const body = await response.text();
    await ctx.dispose();
    throw new Error(`Failed to generate one-time token: ${response.status()} - ${body}`);
  }

  const data: unknown = await response.json();
  await ctx.dispose();

  const token = getString(data, "token");

  if (!token) {
    throw new Error("No token in one-time token response");
  }

  return token;
}
