import { randomUUID } from "node:crypto";
import { type APIResponse, request } from "@playwright/test";
import { NAME_MAX_LENGTH } from "@zoonk/auth/name-rules";
import { closeDatabase, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { getOTPForEmail } from "@zoonk/e2e/fixtures/login-codes";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { appleAccountFixture } from "@zoonk/testing/fixtures/accounts";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getString } from "@zoonk/utils/json";
import { createAuthenticatedApiContext } from "./helpers/auth";

const PASSWORD = "password123";

async function expectApiError({
  code,
  response,
  status,
}: {
  code: string;
  response: APIResponse;
  status: number;
}) {
  expect(response.status()).toBe(status);

  const body = await response.json();

  expect(body.error.code).toBe(code);
}

async function createBearerApiContext({
  baseURL,
  uniqueId,
  withSubscription = false,
}: {
  baseURL: string;
  uniqueId: string;
  withSubscription?: boolean;
}) {
  const email = `e2e-me-${uniqueId}@zoonk.test`;
  const name = `E2E Me User ${uniqueId}`;
  const username = `e2e_me_${uniqueId}`;
  const signupContext = await request.newContext({ baseURL });

  const signupResponse = await signupContext.post("/v1/auth/sign-up/email", {
    data: { email, name, password: PASSWORD, username },
  });

  expect(signupResponse.ok()).toBe(true);

  await signupContext.dispose();

  const user = foundRow(await db.query.users.findFirst({ where: { email } }));

  if (withSubscription) {
    await db
      .insert(tables.subscriptions)
      .values({
        id: randomUUID(),
        plan: "plus",
        provider: "zoonk",
        referenceId: user.id,
        status: "active",
      });
  }

  const signInContext = await request.newContext({ baseURL });

  const signInResponse = await signInContext.post("/v1/auth/sign-in/email", {
    data: { email, password: PASSWORD },
  });

  expect(signInResponse.ok()).toBe(true);

  const signInBody = await signInResponse.json();
  await signInContext.dispose();

  const token = getString(signInBody, "token");

  if (!token) {
    throw new Error("Sign-in response did not include a session token.");
  }

  const apiContext = await request.newContext({
    baseURL,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });

  return { apiContext, email, name, token, userId: user.id, username };
}

test.describe("Current User API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("refuses reads, updates and deletion without a session", async () => {
    const apiContext = await request.newContext({ baseURL });

    const responses = await Promise.all([
      apiContext.get("/v1/me"),
      apiContext.patch("/v1/me", { data: { name: "Unauthenticated User" } }),
      apiContext.delete("/v1/me", { data: {} }),
    ]);

    await Promise.all(
      responses.map((response) => expectApiError({ code: "UNAUTHORIZED", response, status: 401 })),
    );

    await apiContext.dispose();
  });

  test("returns the signed-in user and account state", async () => {
    const uniqueId = uniqueTag();
    const cancelAt = new Date("2027-01-15T12:00:00.000Z");

    const { apiContext, email, name, userId, username } = await createBearerApiContext({
      baseURL,
      uniqueId,
      withSubscription: true,
    });

    await appleAccountFixture({ userId });

    const response = await apiContext.get("/v1/me");

    expect(response.status()).toBe(200);

    const body = await response.json();

    expect(body.user).toMatchObject({ email, emailVerified: false, id: userId, name, username });

    expect(body.account).toMatchObject({
      deletion: { hasAppleAccount: true },
      hasActiveSubscription: true,
      subscription: { plan: "plus", provider: "zoonk", status: "active" },
    });

    await db
      .update(tables.subscriptions)
      .set({ cancelAt, cancelAtPeriodEnd: true })
      .where(eq(tables.subscriptions.referenceId, userId));

    const scheduled = await apiContext.get("/v1/me");

    await expect(scheduled.json()).resolves.toMatchObject({
      account: { subscription: { cancelAt: cancelAt.toISOString() } },
    });

    await apiContext.dispose();
  });

  test("updates the signed-in user's profile and refuses updates outside its contract", async () => {
    const uniqueId = uniqueTag();
    const takenUsername = `taken_me_${uniqueId}`;

    const [{ apiContext, email, name, userId, username }, taken] = await Promise.all([
      createBearerApiContext({ baseURL, uniqueId }),
      userFixture(),
    ]);

    await Promise.all([
      appleAccountFixture({ userId }),
      db.update(tables.users).set({ username: takenUsername }).where(eq(tables.users.id, taken.id)),
    ]);

    const [conflict, ...invalid] = await Promise.all([
      apiContext.patch("/v1/me", { data: { username: takenUsername } }),
      apiContext.patch("/v1/me", { data: {} }),
      apiContext.patch("/v1/me", { data: { role: "admin" } }),
      apiContext.patch("/v1/me", { data: { name: "a".repeat(NAME_MAX_LENGTH + 1) } }),
      ...["", "ab", "a".repeat(31), "invalid-name"].map((invalidUsername) =>
        apiContext.patch("/v1/me", { data: { username: invalidUsername } }),
      ),
    ]);

    await Promise.all([
      expectApiError({ code: "CONFLICT", response: conflict, status: 409 }),
      ...invalid.map((response) =>
        expectApiError({ code: "VALIDATION_ERROR", response, status: 400 }),
      ),
    ]);

    await expect(
      db.query.users.findFirst({ where: { id: userId } }).then(foundRow),
    ).resolves.toMatchObject({ name, username });

    const nextName = `Updated Me User ${uniqueId}`;
    const nextUsername = `updated_me_${uniqueId}`;

    const updateResponse = await apiContext.patch("/v1/me", {
      data: { name: nextName, username: nextUsername },
    });

    expect(updateResponse.status()).toBe(200);

    const updateBody = await updateResponse.json();

    expect(updateBody.user).toMatchObject({
      email,
      id: userId,
      name: nextName,
      username: nextUsername,
    });

    expect(updateBody.account.deletion.hasAppleAccount).toBe(true);

    const user = foundRow(await db.query.users.findFirst({ where: { id: userId } }));

    expect(user.name).toBe(nextName);
    expect(user.username).toBe(nextUsername);

    const getResponse = await apiContext.get("/v1/me");
    const getBody = await getResponse.json();

    expect(getBody.user.name).toBe(nextName);
    expect(getBody.user.username).toBe(nextUsername);

    // Better Auth's answer to the update set session cookies, which the context sends back.
    const secondUpdate = await apiContext.patch("/v1/me", { data: { name } });

    expect(secondUpdate.status()).toBe(200);

    const signOut = await apiContext.delete("/v1/sessions/current");

    expect(signOut.status()).toBe(204);

    await apiContext.dispose();
  });

  test("serves a cookie session, whose updates and deletion need a same-origin Origin header", async () => {
    const { apiContext, uniqueId, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "me-cookie",
    });

    const storageState = await apiContext.storageState();

    const [missingOriginContext, crossOriginContext, invalidBearerContext] = await Promise.all([
      request.newContext({ baseURL, storageState }),
      request.newContext({
        baseURL,
        extraHTTPHeaders: { Origin: "https://attacker.example" },
        storageState,
      }),
      request.newContext({
        baseURL,
        extraHTTPHeaders: {
          Authorization: "Bearer invalid.signature",
          Origin: "https://attacker.example",
        },
        storageState,
      }),
    ]);

    const read = await apiContext.get("/v1/me");

    expect(read.status()).toBe(200);
    await expect(read.json()).resolves.toMatchObject({ user: { id: user.id } });

    const refused = await Promise.all([
      missingOriginContext.patch("/v1/me", { data: { name: "Missing Origin" } }),
      crossOriginContext.patch("/v1/me", { data: { name: "Cross Origin" } }),
      missingOriginContext.delete("/v1/me", { data: {} }),
      crossOriginContext.delete("/v1/me", { data: {} }),
    ]);

    await Promise.all(
      refused.map((response) => expectApiError({ code: "FORBIDDEN", response, status: 403 })),
    );

    const invalidBearer = await Promise.all([
      invalidBearerContext.get("/v1/me"),
      invalidBearerContext.patch("/v1/me", { data: { name: "Invalid Bearer" } }),
      invalidBearerContext.delete("/v1/me", { data: {} }),
    ]);

    await Promise.all(
      invalidBearer.map((response) =>
        expectApiError({ code: "UNAUTHORIZED", response, status: 401 }),
      ),
    );

    await expect(
      db.query.users.findFirst({ where: { id: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ name: `E2E User ${uniqueId}` });

    const updated = await apiContext.patch("/v1/me", { data: { name: "Same-origin Cookie User" } });

    expect(updated.status()).toBe(200);

    await expect(
      db.query.users.findFirst({ where: { id: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ name: "Same-origin Cookie User" });

    const deleted = await apiContext.delete("/v1/me", { data: {} });

    expect(deleted.status()).toBe(200);
    await expect(db.query.users.findFirst({ where: { id: user.id } })).resolves.toBeUndefined();

    await Promise.all([
      apiContext.dispose(),
      missingOriginContext.dispose(),
      crossOriginContext.dispose(),
      invalidBearerContext.dispose(),
    ]);
  });

  test("deletes an account with a stale session only after email OTP reauthentication", async () => {
    const uniqueId = uniqueTag();

    const { apiContext, email, token, userId } = await createBearerApiContext({
      baseURL,
      uniqueId,
    });

    const personalizedCourse = await courseFixture({
      format: "personalized",
      title: `Email deletion course ${uniqueId}`,
      userId,
    });

    await Promise.all([
      db
        .update(tables.sessions)
        .set({ createdAt: new Date(Date.now() - 2 * 86_400_000) })
        .where(eq(tables.sessions.token, token)),
      db.update(tables.users).set({ emailVerified: true }).where(eq(tables.users.id, userId)),
    ]);

    const stale = await apiContext.delete("/v1/me", { data: {} });

    await expectApiError({ code: "FORBIDDEN", response: stale, status: 403 });

    await expect(db.query.users.findFirst({ where: { id: userId } })).resolves.toBeDefined();

    const otpResponse = await apiContext.post("/v1/email-sign-in-codes", { data: { email } });

    expect(otpResponse.status()).toBe(204);

    const otp = await getOTPForEmail(email);

    if (!otp) {
      throw new Error("Account deletion OTP was not stored");
    }

    const response = await apiContext.delete("/v1/me", {
      data: { emailCredentials: { email, otp } },
    });

    expect(response.status()).toBe(200);
    await expect(response.json()).resolves.toEqual({ appleAuthorizationRevoked: null });

    const [user, course, sessionCount] = await Promise.all([
      db.query.users.findFirst({ where: { id: userId } }),
      db.query.courses.findFirst({ where: { id: personalizedCourse.id } }),
      db.$count(tables.sessions, eq(tables.sessions.userId, userId)),
    ]);

    expect(user).toBeUndefined();
    expect(course).toBeUndefined();
    expect(sessionCount).toBe(0);

    await apiContext.dispose();
  });

  test("deletes the account, learning data, auth state, and local subscriptions", async () => {
    const uniqueId = uniqueTag();

    const { apiContext, email, token, userId } = await createBearerApiContext({
      baseURL,
      uniqueId,
      withSubscription: true,
    });

    const [otherUser, organization] = await Promise.all([
      userFixture(),
      organizationFixture({ kind: "brand" }),
    ]);

    const [personalizedCourse, sharedCourse] = await Promise.all([
      courseFixture({
        format: "personalized",
        title: `Personalized account deletion course ${uniqueId}`,
        userId,
      }),
      courseFixture({
        isPublished: true,
        organizationId: organization.id,
        title: `Shared account deletion course ${uniqueId}`,
      }),
    ]);

    const [ownGoal, otherGoal] = await Promise.all([
      goalFixture({ primaryCourseId: sharedCourse.id, userId }),
      goalFixture({ primaryCourseId: sharedCourse.id, userId: otherUser.id }),
    ]);

    await appleAccountFixture({ userId });

    const otpContext = await request.newContext({ baseURL });
    const otpIdentifier = `sign-in-otp-${email}`;

    const otpResponse = await otpContext.post("/v1/auth/email-otp/send-verification-otp", {
      data: { email, type: "sign-in" },
    });

    expect(otpResponse.ok()).toBe(true);

    await expect(
      db.$count(tables.verifications, eq(tables.verifications.identifier, otpIdentifier)),
    ).resolves.toBe(1);

    const response = await apiContext.delete("/v1/me", { data: {} });

    expect(response.status()).toBe(200);
    await expect(response.json()).resolves.toEqual({ appleAuthorizationRevoked: false });

    const [
      user,
      accountCount,
      sessionCount,
      progressCount,
      subscriptionCount,
      verificationCount,
      deletedCourse,
      preservedSharedCourse,
      deletedGoal,
      preservedGoal,
    ] = await Promise.all([
      db.query.users.findFirst({ where: { id: userId } }),
      db.$count(tables.accounts, eq(tables.accounts.userId, userId)),
      db.$count(tables.sessions, matching.sessions({ token, userId })),
      db.$count(tables.userProgress, eq(tables.userProgress.userId, userId)),
      db.$count(tables.subscriptions, eq(tables.subscriptions.referenceId, userId)),
      db.$count(tables.verifications, eq(tables.verifications.identifier, otpIdentifier)),
      db.query.courses.findFirst({ where: { id: personalizedCourse.id } }),
      db.query.courses.findFirst({ where: { id: sharedCourse.id } }),
      db.query.goals.findFirst({ where: { id: ownGoal.id } }),
      db.query.goals.findFirst({ where: { id: otherGoal.id } }),
    ]);

    expect(user).toBeUndefined();
    expect(accountCount).toBe(0);
    expect(sessionCount).toBe(0);
    expect(progressCount).toBe(0);
    expect(subscriptionCount).toBe(0);
    expect(verificationCount).toBe(0);
    expect(deletedCourse).toBeUndefined();
    expect(preservedSharedCourse).toBeDefined();
    expect(deletedGoal).toBeUndefined();
    expect(preservedGoal).toBeDefined();

    const accountResponse = await apiContext.get("/v1/me");

    await expectApiError({ code: "UNAUTHORIZED", response: accountResponse, status: 401 });

    await Promise.all([apiContext.dispose(), otpContext.dispose()]);
  });
});
