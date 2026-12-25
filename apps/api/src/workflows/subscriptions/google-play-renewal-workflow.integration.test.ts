import { generateKeyPairSync, randomUUID } from "node:crypto";
import { waitForSleep } from "@workflow/vitest";
import { db, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest";
import { type Run, getRun, start } from "workflow/api";
import { googlePlayRenewalWorkflow } from "./google-play-renewal-workflow";

const realFetch = globalThis.fetch;
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });

const SERVICE_ACCOUNT_KEY = JSON.stringify({
  client_email: "play-billing@zoonk-test.iam.gserviceaccount.com",
  private_key: privateKey.export({ format: "pem", type: "pkcs8" }),
});

const google = {
  acknowledged: true,
  acknowledgements: [] as string[],
  answer: "renewed" as "down" | "gone" | "renewed",
  reads: [] as string[],
  renewedUntil: new Date(0),
};

function getRenewedPurchase() {
  return {
    acknowledgementState: google.acknowledged
      ? "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED"
      : "ACKNOWLEDGEMENT_STATE_PENDING",
    lineItems: [
      {
        autoRenewingPlan: { autoRenewEnabled: true },
        expiryTime: google.renewedUntil.toISOString(),
        offerDetails: { basePlanId: "monthly" },
        productId: "plus",
      },
    ],
    startTime: new Date(Date.now() - 30 * MS_PER_DAY).toISOString(),
    subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
  };
}

/** Google's HTTP boundary; the workflow runtime's own requests go through. */
async function googleFetch(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : input);

  if (url.href === "https://oauth2.googleapis.com/token") {
    return Response.json({ access_token: "test-access-token", expires_in: 3600 });
  }

  if (url.hostname !== "androidpublisher.googleapis.com") {
    return realFetch(input, init);
  }

  if (url.pathname.endsWith(":acknowledge")) {
    google.acknowledged = true;
    google.acknowledgements.push(url.pathname);
    return new Response(null, { status: 200 });
  }

  google.reads.push(url.pathname);

  if (google.answer === "down") {
    return new Response(null, { status: 503 });
  }

  if (google.answer === "gone") {
    return new Response(null, { status: 410 });
  }

  return Response.json(getRenewedPurchase());
}

/** A Plus learner whose paid period ended a minute ago with no word from Google yet. */
async function lapsedRenewal({ acknowledged = true }: { acknowledged?: boolean } = {}) {
  const user = await userFixture();
  const lapsedAt = new Date(Date.now() - MS_PER_MINUTE);

  return db
    .insert(tables.subscriptions)
    .values({
      billingInterval: "month",
      periodEnd: lapsedAt,
      periodStart: new Date(lapsedAt.getTime() - 30 * MS_PER_DAY),
      plan: "plus",
      provider: "google",
      providerAcknowledged: acknowledged,
      providerSignedAt: lapsedAt,
      providerSubscriptionId: `purchase-token.${randomUUID()}`,
      referenceId: user.id,
      status: "active",
      userId: user.id,
    })
    .returning()
    .then(foundRow);
}

async function wakeAndWaitForSuccessor(run: Run<string | null>) {
  const sleepId = await waitForSleep(run);
  await run.wakeUp({ correlationIds: [sleepId] });
  const nextRunId = await run.returnValue;

  if (!nextRunId) {
    return null;
  }

  const nextRun = getRun<string | null>(nextRunId);
  await waitForSleep(nextRun);
  return nextRun;
}

function findSubscription(id: string) {
  return db.query.subscriptions.findFirst({ where: { id } }).then(foundRow);
}

describe(googlePlayRenewalWorkflow, () => {
  beforeEach(() => {
    google.acknowledged = true;
    google.acknowledgements = [];
    google.answer = "renewed";
    google.reads = [];
    google.renewedUntil = new Date(Date.now() + 30 * MS_PER_DAY);
    vi.stubEnv("GOOGLE_PLAY_SERVICE_ACCOUNT_KEY", SERVICE_ACCOUNT_KEY);
    vi.stubGlobal("fetch", vi.fn(googleFetch));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("keeps one live run per subscription, which saves what Google says at its checkpoint", async () => {
    const subscription = await lapsedRenewal();
    const run = await start(googlePlayRenewalWorkflow, [subscription.id]);
    await waitForSleep(run);

    const duplicate = await start(googlePlayRenewalWorkflow, [subscription.id]);

    await expect(duplicate.returnValue).resolves.toBeNull();
    expect(google.reads).toStrictEqual([]);

    await expect(wakeAndWaitForSuccessor(run)).resolves.not.toBeNull();
    expect(google.reads).toHaveLength(1);

    await expect(findSubscription(subscription.id)).resolves.toMatchObject({
      endedAt: null,
      periodEnd: google.renewedUntil,
      status: "active",
    });
  });

  it("keeps one run through days without Google while saves start others, until Google answers", async () => {
    const subscription = await lapsedRenewal();
    google.answer = "down";

    const firstRun = await start(googlePlayRenewalWorkflow, [subscription.id]);
    const retry = await wakeAndWaitForSuccessor(firstRun);
    assert(retry);
    const scheduledBySave = await start(googlePlayRenewalWorkflow, [subscription.id]);

    await expect(scheduledBySave.returnValue).resolves.toBeNull();

    const nextRetry = await wakeAndWaitForSuccessor(retry);
    assert(nextRetry);
    google.answer = "renewed";
    const afterRenewal = await wakeAndWaitForSuccessor(nextRetry);

    expect(afterRenewal).not.toBeNull();

    await expect(findSubscription(subscription.id)).resolves.toMatchObject({
      endedAt: null,
      periodEnd: google.renewedUntil,
    });
  });

  it("ends a subscription Google calls permanently invalid and stops checking it", async () => {
    const subscription = await lapsedRenewal();
    google.answer = "gone";

    const run = await start(googlePlayRenewalWorkflow, [subscription.id]);

    await expect(wakeAndWaitForSuccessor(run)).resolves.toBeNull();
    await expect(findSubscription(subscription.id)).resolves.toMatchObject({ status: "canceled" });
  });

  it("acknowledges a purchase whose acknowledgement is still pending at its first checkpoint", async () => {
    const subscription = await lapsedRenewal({ acknowledged: false });
    google.acknowledged = false;

    const run = await start(googlePlayRenewalWorkflow, [subscription.id]);
    await wakeAndWaitForSuccessor(run);

    expect(google.acknowledgements).toHaveLength(1);
  });
});
