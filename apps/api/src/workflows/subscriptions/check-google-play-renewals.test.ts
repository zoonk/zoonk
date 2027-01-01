import { generateKeyPairSync, randomUUID } from "node:crypto";
import { db, foundRow } from "@zoonk/db";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkGooglePlayRenewals } from "./check-google-play-renewals";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });

const SERVICE_ACCOUNT_KEY = JSON.stringify({
  client_email: "play-billing@zoonk-test.iam.gserviceaccount.com",
  private_key: privateKey.export({ format: "pem", type: "pkcs8" }),
});

/** A Plus learner whose paid period ended a minute ago with no word from Google yet. */
async function lapsedRenewal() {
  const user = await userFixture();
  const lapsedAt = new Date(Date.now() - MS_PER_MINUTE);

  return subscriptionFixture({
    billingInterval: "month",
    periodEnd: lapsedAt,
    periodStart: new Date(lapsedAt.getTime() - 30 * MS_PER_DAY),
    provider: "google",
    providerAcknowledged: true,
    providerSignedAt: lapsedAt,
    providerSubscriptionId: `purchase-token.${randomUUID()}`,
    referenceId: user.id,
    userId: user.id,
  });
}

function findStatus(id: string) {
  return db.query.subscriptions
    .findFirst({ where: { id } })
    .then(foundRow)
    .then(({ status }) => status);
}

describe(checkGooglePlayRenewals, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("ends a lapsed purchase Google says is gone, though Google doesn't answer for another", async () => {
    const [gone, unanswered] = await Promise.all([lapsedRenewal(), lapsedRenewal()]);

    vi.stubEnv("GOOGLE_PLAY_SERVICE_ACCOUNT_KEY", SERVICE_ACCOUNT_KEY);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const { href } = new URL(input instanceof Request ? input.url : input);

        if (href === "https://oauth2.googleapis.com/token") {
          return Response.json({ access_token: "test-access-token", expires_in: 3600 });
        }

        return new Response(null, {
          status: href.includes(gone.providerSubscriptionId ?? "") ? 410 : 503,
        });
      }),
    );

    await checkGooglePlayRenewals();

    await expect(findStatus(gone.id)).resolves.toBe("canceled");
    await expect(findStatus(unanswered.id)).resolves.toBe("active");
  });
});
