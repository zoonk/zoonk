import { phoneHeaders } from "@/_test-utils/phone-headers";
import { db, foundRow } from "@zoonk/db";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as createGuest } from "./route";

vi.mock("@zoonk/auth", async () => {
  const { authHarness } =
    await import("../../../../../../packages/auth/src/_test-utils/auth-harness");

  const { baseAuthConfig, baseAuthPlugins, bearer, betterAuth, guestPlugin, signInDatabaseHooks } =
    authHarness;

  return {
    auth: betterAuth({
      ...baseAuthConfig,
      advanced: { ...baseAuthConfig.advanced, disableOriginCheck: false },
      databaseHooks: signInDatabaseHooks,
      plugins: [...baseAuthPlugins, bearer(), guestPlugin()],
      rateLimit: { enabled: true, storage: "database" },
      secret: "guest-api-test-secret-with-enough-entropy",
    }),
  };
});

const BASE_URL = "http://localhost:9002";

function createGuestRequest(headers: Headers) {
  return new NextRequest(`${BASE_URL}/v1/guests`, {
    body: JSON.stringify({}),
    headers,
    method: "POST",
  });
}

async function guestOf(extra: Record<string, string>) {
  const response = await createGuest(createGuestRequest(phoneHeaders(extra)));
  const { token } = await response.json();

  const session = foundRow(
    await db.query.sessions.findFirst({
      where: { token },
      with: { user: { columns: { analyticsDisabled: true } } },
    }),
  );

  return session.user;
}

describe("guests through the API", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("E2E_TESTING", "false");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each<Record<string, string>>([
    {},
    {
      "x-app-attest-assertion": "obsolete",
      "x-app-attest-challenge": "obsolete",
      "x-app-attest-key-id": "obsolete",
      "x-play-integrity-challenge": "obsolete",
      "x-play-integrity-token": "obsolete",
    },
  ])("makes a guest without proof or with obsolete proof headers: %j", async (extra) => {
    const response = await createGuest(createGuestRequest(phoneHeaders(extra)));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({ token: expect.any(String) });
  });

  it("keeps a Firebase Test Lab robot's guest out of stats, and a phone's guest a learner", async () => {
    await expect(guestOf({ "zoonk-automated-test": "firebase-test-lab" })).resolves.toStrictEqual({
      analyticsDisabled: true,
    });

    await expect(guestOf({})).resolves.toStrictEqual({ analyticsDisabled: false });
  });
});
