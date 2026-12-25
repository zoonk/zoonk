import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { betterAuth } from "better-auth/minimal";
import { describe, expect, it, vi } from "vitest";
import { captureAccountDeletionCleanup } from "../account-deletion";
import { BETTER_AUTH_BASE_PATH } from "../config";
import {
  createTestEmail,
  guestAuth,
  signInAsGuest,
  signUp as signUpLearner,
} from "../guests/_test-utils/guest-auth";
import { baseAuthConfig, baseAuthPlugins } from "../server";
import { accessGuardsPlugin } from "./access-guards";

const stripeMocks = vi.hoisted(() => ({ create: vi.fn(), search: vi.fn() }));

vi.mock("../stripe/client", () => ({
  stripeClient: {
    checkout: { sessions: { create: stripeMocks.create } },
    customers: { create: stripeMocks.create, search: stripeMocks.search },
    prices: { list: stripeMocks.search },
  },
}));

vi.mock("@vercel/blob", () => ({
  del: vi.fn(),
  list: vi.fn().mockResolvedValue({ blobs: [], hasMore: false }),
}));

const UPGRADE_BODY = { cancelUrl: "/", plan: "plus", successUrl: "/" };

const organizationAuth = betterAuth({
  ...baseAuthConfig,
  baseURL: "http://localhost:3000",
  emailAndPassword: {
    enabled: true,
    password: {
      hash: async (password) => password,
      verify: async ({ hash, password }) => hash === password,
    },
  },
  plugins: [...baseAuthPlugins, accessGuardsPlugin()],
  rateLimit: { enabled: false },
  secret: "access-guards-test-secret-with-enough-entropy",
});

async function signInAsBrandOwner() {
  const [organization, signUp] = await Promise.all([
    db
      .insert(tables.organizations)
      .values({ kind: "brand", name: "Brand", slug: `brand-${randomUUID()}` })
      .returning()
      .then(foundRow),
    organizationAuth.api.signUpEmail({
      body: {
        email: `brand-owner-${randomUUID()}@example.test`,
        name: "Owner",
        password: "pass1234",
      },
      returnHeaders: true,
    }),
  ]);

  await db
    .insert(tables.members)
    .values({ organizationId: organization.id, role: "owner", userId: signUp.response.user.id });

  const cookie = signUp.headers
    .getSetCookie()
    .map((setCookie) => setCookie.split(";")[0])
    .join("; ");

  return { headers: new Headers({ cookie }), organization };
}

async function signUpProfileLearner() {
  const signUp = await organizationAuth.api.signUpEmail({
    body: { email: `profile-${randomUUID()}@example.test`, name: "Ana", password: "pass1234" },
    returnHeaders: true,
  });

  const cookie = signUp.headers
    .getSetCookie()
    .map((setCookie) => setCookie.split(";")[0])
    .join("; ");

  return { headers: new Headers({ cookie }), userId: signUp.response.user.id };
}

const INVALID_PROFILE_UPDATE = { code: "INVALID_PROFILE_UPDATE", status: 400 };

async function updateUser({
  auth = organizationAuth,
  body,
  headers,
}: {
  auth?: typeof organizationAuth | typeof guestAuth;
  body: unknown;
  headers: Headers;
}) {
  const requestHeaders = new Headers(headers);
  requestHeaders.set("content-type", "application/json");
  requestHeaders.set("origin", "http://localhost:3000");

  const response = await auth.handler(
    new Request(`http://localhost:3000${BETTER_AUTH_BASE_PATH}/update-user`, {
      body: JSON.stringify(body),
      headers: requestHeaders,
      method: "POST",
    }),
  );

  const text = await response.text();
  const answer: unknown = text ? JSON.parse(text) : null;

  return { code: getString(answer, "code"), status: response.status };
}

describe("access guards", () => {
  it("asks guests to create an account before checkout", async () => {
    const { headers } = await signInAsGuest();

    await expect(
      guestAuth.api.upgradeSubscription({ body: UPGRADE_BODY, headers }),
    ).rejects.toMatchObject({ body: { code: "GUEST_PURCHASE_NOT_ALLOWED" }, statusCode: 403 });

    expect(stripeMocks.create).not.toHaveBeenCalled();
  });

  it("refuses a checkout while the learner has Plus, naming where it's managed", async () => {
    const { headers, userId } = await signUpLearner({ email: createTestEmail() });
    const dayFromNow = new Date(Date.now() + 86_400_000);

    await db
      .insert(tables.subscriptions)
      .values({
        periodEnd: dayFromNow,
        plan: "plus",
        provider: "apple",
        providerSubscriptionId: randomUUID(),
        referenceId: userId,
        status: "active",
        userId,
      });

    await expect(
      guestAuth.api.upgradeSubscription({ body: UPGRADE_BODY, headers }),
    ).rejects.toMatchObject({
      body: { code: "PLUS_ALREADY_ACTIVE", provider: "apple" },
      statusCode: 409,
    });

    expect(stripeMocks.create).not.toHaveBeenCalled();
  });

  it("starts a checkout only for a web page's own session", async () => {
    const [guest, learner] = await Promise.all([
      guestAuth.api.signInAnonymous(),
      signUpLearner({ email: createTestEmail() }),
    ]);

    const authorization = `Bearer ${guest.token}`;
    const cookie = learner.headers.get("cookie") ?? "";

    await Promise.all(
      [new Headers({ authorization }), new Headers({ authorization, cookie }), new Headers()].map(
        (headers) =>
          expect(
            guestAuth.api.upgradeSubscription({ body: UPGRADE_BODY, headers }),
          ).rejects.toMatchObject({ body: { code: "UNAUTHORIZED" }, statusCode: 401 }),
      ),
    );

    expect(stripeMocks.create).not.toHaveBeenCalled();
  });

  it("refuses an owner every organization endpoint, since core asks for a passkey", async () => {
    const { headers, organization } = await signInAsBrandOwner();
    headers.set("content-type", "application/json");
    headers.set("origin", "http://localhost:3000");

    const endpoints = Object.values<{ options?: { method?: unknown }; path?: string }>(
      organizationAuth.api,
    ).flatMap(({ options, path }) =>
      path?.startsWith("/organization/") ? [{ method: String(options?.method), path }] : [],
    );

    const answers = await Promise.all(
      endpoints.map(async ({ method, path }) => {
        const { status } = await organizationAuth.handler(
          new Request(`http://localhost:3000${BETTER_AUTH_BASE_PATH}${path}`, {
            body:
              method === "POST"
                ? JSON.stringify({
                    data: { name: "Renamed" },
                    email: "agent@example.test",
                    organizationId: organization.id,
                    role: "owner",
                  })
                : undefined,
            headers,
            method,
          }),
        );

        return { path, status };
      }),
    );

    expect(answers.length).toBeGreaterThan(0);
    expect(answers.filter(({ status }) => status !== 403)).toStrictEqual([]);

    await expect(
      db.query.organizations
        .findFirst({
          columns: { name: true },
          where: { id: organization.id },
          with: { invitations: true },
        })
        .then(foundRow),
    ).resolves.toStrictEqual({ invitations: [], name: organization.name });
  });

  it("changes a learner's name and username only to text", async () => {
    const { headers, userId } = await signUpProfileLearner();

    const refusals = await Promise.all(
      [{ username: { set: "admin" } }, { name: { set: "a".repeat(5000) } }].map((body) =>
        updateUser({ body, headers }),
      ),
    );

    expect(refusals).toStrictEqual([INVALID_PROFILE_UPDATE, INVALID_PROFILE_UPDATE]);

    await expect(
      db.query.users.findFirst({ where: { id: userId } }).then(foundRow),
    ).resolves.toMatchObject({ name: "Ana", username: null });
  });

  it("changes no other account field", async () => {
    const [learner, stripeLearner] = await Promise.all([
      signUpProfileLearner(),
      signUpLearner({ email: createTestEmail() }),
    ]);

    const refusals = await Promise.all([
      updateUser({ body: { image: "https://example.test/a.png" }, headers: learner.headers }),
      updateUser({
        auth: guestAuth,
        body: { stripeCustomerId: "cus_someone_else" },
        headers: stripeLearner.headers,
      }),
    ]);

    expect(refusals).toStrictEqual([INVALID_PROFILE_UPDATE, INVALID_PROFILE_UPDATE]);

    await expect(
      db.query.users.findMany({
        columns: { image: true, stripeCustomerId: true },
        where: { id: { in: [learner.userId, stripeLearner.userId] } },
      }),
    ).resolves.toStrictEqual([
      { image: null, stripeCustomerId: null },
      { image: null, stripeCustomerId: null },
    ]);
  });

  it("still changes a learner's name and username", async () => {
    const { headers, userId } = await signUpProfileLearner();
    const username = `ana_${randomUUID().slice(0, 8)}`;

    await expect(
      updateUser({ body: { name: "Ana Lima", username: username.toUpperCase() }, headers }),
    ).resolves.toMatchObject({ status: 200 });

    await expect(
      db.query.users.findFirst({ where: { id: userId } }).then(foundRow),
    ).resolves.toMatchObject({ name: "Ana Lima", username });
  });

  it("requires the deletion channel that reports provider cleanup", async () => {
    const { headers } = await signInAsBrandOwner();
    const session = await organizationAuth.api.getSession({ headers });

    await expect(organizationAuth.api.deleteUser({ body: {}, headers })).rejects.toMatchObject({
      body: { code: "ACCOUNT_DELETION_ELSEWHERE" },
      statusCode: 403,
    });

    await captureAccountDeletionCleanup({
      operation: () => organizationAuth.api.deleteUser({ body: {}, headers }),
    });

    await expect(
      db.query.users.findFirst({ where: { id: foundRow(session).user.id } }),
    ).resolves.toBeUndefined();
  });
});
