import { type APIResponse, request } from "@playwright/test";
import { languageConversationSetupSchema } from "@zoonk/core/language/conversations/conversation-contract";
import { liveCallSdpResponseSchema } from "@zoonk/core/live-calls/live-call-setup-contract";
import { db, foundRow } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { LIVE_CALL_SDP_OFFER, languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { TEST_LIVE_SDP_ANSWER } from "../../../packages/e2e/src/live-call-providers";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

const OFFER = { sdp: LIVE_CALL_SDP_OFFER };

async function statusOf(responsePromise: Promise<APIResponse>) {
  const response = await responsePromise;
  return response.status();
}

test("a call is its learner's alone: it reserves, takes one offer and ends however often it's told", async () => {
  const baseURL = process.env.E2E_BASE_URL ?? "";

  const [learner, stranger, anonymous] = await Promise.all([
    createBearerLearner({ baseURL, prefix: "live-contract" }),
    createBearerLearner({ baseURL, prefix: "live-stranger" }),
    request.newContext({ baseURL }),
  ]);

  try {
    const { renting } = await languageGoalFixture({ userId: learner.userId });

    const started = await learner.api.post("/v1/language-conversations", {
      data: { chapterId: renting.id, kind: "practice", minutes: 1 },
    });

    expect(started.status()).toBe(201);

    const { conversationId } = (await started.json()) as { conversationId: string };
    const path = `/v1/language-conversations/${conversationId}/calls`;

    await expect(statusOf(anonymous.post(path))).resolves.toBe(401);
    await expect(statusOf(stranger.api.post(path))).resolves.toBe(404);

    const setup = await readBody({
      response: await learner.api.post(path),
      schema: languageConversationSetupSchema,
      status: 201,
    });

    const endPath = `${path}/${setup.connectionId}/end`;

    expect(setup.sessionUrl).toBe(`${path}/${setup.connectionId}/sdp`);
    expect(new Date(setup.deadlineAt).getTime()).toBeGreaterThan(Date.now());

    await expect(statusOf(anonymous.post(setup.sessionUrl, { data: OFFER }))).resolves.toBe(401);
    await expect(statusOf(stranger.api.post(setup.sessionUrl, { data: OFFER }))).resolves.toBe(404);

    const session = await readBody({
      response: await learner.api.post(setup.sessionUrl, { data: OFFER }),
      schema: liveCallSdpResponseSchema,
      status: 201,
    });

    expect(session.sdp).toBe(TEST_LIVE_SDP_ANSWER);

    const duplicate = await learner.api.post(setup.sessionUrl, { data: OFFER });

    expect(duplicate.status()).toBe(409);
    await expect(duplicate.json()).resolves.toMatchObject({ error: { code: "CONNECTION_USED" } });

    await expect(statusOf(stranger.api.post(endPath))).resolves.toBe(404);

    const connection = () =>
      db.query.liveCallConnections.findFirst({ where: { id: setup.connectionId } }).then(foundRow);

    await expect(connection()).resolves.toMatchObject({ state: "live" });

    await expect(statusOf(learner.api.post(endPath))).resolves.toBe(204);
    await expect(statusOf(learner.api.post(endPath))).resolves.toBe(204);
    await expect(connection()).resolves.toMatchObject({ endReason: "learner", state: "ended" });
  } finally {
    await Promise.all([learner.api.dispose(), stranger.api.dispose(), anonymous.dispose()]);
  }
});
