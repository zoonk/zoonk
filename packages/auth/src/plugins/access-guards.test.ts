import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { getString } from "@zoonk/utils/json";
import { betterAuth } from "better-auth/minimal";
import { describe, expect, it, vi } from "vitest";
import { toCookieHeaders } from "../_test-utils/cookie-headers";
import { plainPasswords } from "../_test-utils/plain-passwords";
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
  emailAndPassword: plainPasswords,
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

  return { headers: toCookieHeaders(signUp.headers), organization };
}

async function signUpProfileLearner() {
  const signUp = await organizationAuth.api.signUpEmail({
    body: { email: `profile-${randomUUID()}@example.test`, name: "Ana", password: "pass1234" },
    returnHeaders: true,
  });

  return { headers: toCookieHeaders(signUp.headers), userId: signUp.response.user.id };
}

async function updateUser({ body, headers }: { body: unknown; headers: Headers }) {
  const requestHeaders = new Headers(headers);
  requestHeaders.set("content-type", "application/json");
  requestHeaders.set("origin", "http://localhost:3000");

  const response = await organizationAuth.handler(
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

    await subscriptionFixture({
      periodEnd: dayFromNow,
      provider: "apple",
      providerSubscriptionId: randomUUID(),
      referenceId: userId,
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

  it("changes no account field from a request, since a public name is checked first", async () => {
    const { headers, userId } = await signUpProfileLearner();

    const refusals = await Promise.all(
      [
        { name: "Something hateful" },
        { username: "someone_else" },
        { image: "https://example.test/a.png" },
      ].map((body) => updateUser({ body, headers })),
    );

    expect(refusals).toStrictEqual(
      Array.from({ length: 3 }, () => ({ code: "PROFILE_CHANGES_ELSEWHERE", status: 403 })),
    );

    await expect(
      db.query.users.findFirst({ where: { id: userId } }).then(foundRow),
    ).resolves.toMatchObject({ image: null, name: "Ana", username: null });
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
      oweClosedPage: vi.fn(),
    });

    await expect(
      db.query.users.findFirst({ where: { id: foundRow(session).user.id } }),
    ).resolves.toBeUndefined();
  });
});
