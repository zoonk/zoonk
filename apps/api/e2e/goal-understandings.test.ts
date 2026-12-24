import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import {
  onboardingResumeSchema,
  pathOnboardingDraftViewSchema,
  startMaterialSchema,
} from "@zoonk/core/view-models/onboarding/onboarding-view-schemas";
import { closeDatabase, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

test.describe("Goal understandings API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("requires a session", async () => {
    const anonymous = await request.newContext({ baseURL });
    const path = `/v1/goal-understandings/${randomUUID()}`;

    const responses = await Promise.all([
      anonymous.post("/v1/goal-understandings", { data: { goal: "physics", language: "en" } }),
      anonymous.get(path),
      anonymous.patch(path, { data: { field: "title", goal: 0, value: "Physics" } }),
      anonymous.post(`${path}/generations`),
      anonymous.get("/v1/me/onboarding-resume"),
      anonymous.get("/v1/onboarding/material"),
      anonymous.put("/v1/onboarding/material", { data: { revision: null, sourceIds: [] } }),
    ]);

    expect(responses.map((response) => response.status())).toEqual([
      401, 401, 401, 401, 401, 401, 401,
    ]);

    await anonymous.dispose();
  });

  test("only the learner who confirmed the whole card can reopen it for editing", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "release" }),
      createBearerLearner({ baseURL, prefix: "release-other" }),
    ]);

    const draft = await onboardingDraftFixture({ userId });
    const setup = { details: { onboardingId: draft.id }, planRevealedAt: null, userId };
    const goals = await Promise.all([goalFixture(setup), goalFixture(setup)]);
    const goalIds = goals.map(({ id }) => id);
    const path = `/v1/goal-understandings/${draft.id}/release`;

    const anonymous = await request.newContext({ baseURL });
    const signedOut = await anonymous.post(path, { data: { goalIds } });
    await anonymous.dispose();
    const stranger = await other.api.post(path, { data: { goalIds } });
    const partial = await api.post(path, { data: { goalIds: goalIds.slice(0, 1) } });
    const released = await api.post(path, { data: { goalIds } });

    expect(signedOut.status()).toBe(401);
    expect(stranger.status()).toBe(409);
    expect(partial.status()).toBe(409);
    expect(released.status()).toBe(204);

    await expect(
      db.$count(tables.goals, matching.goals({ id: { in: [...goalIds] }, status: "archived" })),
    ).resolves.toBe(2);

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("understands words read today at once, keeps fixes and is where the learner continues", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "understanding" }),
      createBearerLearner({ baseURL, prefix: "understanding-other" }),
    ]);

    const goal = `learn to weld for work ${randomUUID()}`;

    await goalUnderstandingFixture({
      goal,
      result: {
        goals: [
          {
            countryDependent: false,
            kind: "learn",
            subject: "Welding",
            subjectIsDiscipline: true,
            title: "Learn to weld",
          },
        ],
        route: "goals",
      },
      userId,
    });

    const response = await api.post("/v1/goal-understandings", {
      data: { goal, language: "en", timeZone: "America/New_York" },
    });

    const draft = await readBody({ response, schema: pathOnboardingDraftViewSchema, status: 201 });

    expect(response.headers().location).toBe(`/v1/goal-understandings/${draft.id}`);

    expect(draft).toMatchObject({
      generationId: null,
      goalId: null,
      prompt: goal,
      status: "understood",
    });

    const path = `/v1/goal-understandings/${draft.id}`;

    await expect(
      readBody({ response: await api.get(path), schema: pathOnboardingDraftViewSchema }),
    ).resolves.toStrictEqual(draft);

    await expect(
      readBody({
        response: await api.post(`${path}/generations`),
        schema: pathOnboardingDraftViewSchema,
      }),
    ).resolves.toMatchObject({ status: "understood" });

    const fixed = await readBody({
      response: await api.patch(path, { data: { field: "title", goal: 0, value: "Weld pipes" } }),
      schema: pathOnboardingDraftViewSchema,
    });

    expect(fixed.understanding).toMatchObject({ goals: [{ draft: { title: "Weld pipes" } }] });

    const clarified = await readBody({
      response: await api.patch(path, { data: { field: "purpose", goal: 0, value: "interview" } }),
      schema: pathOnboardingDraftViewSchema,
    });

    expect(clarified.understanding).toMatchObject({
      goals: [{ draft: { details: { purpose: "interview" }, title: "Weld pipes" } }],
    });

    const [pastDate, badEdit, hidden] = await Promise.all([
      api.patch(path, { data: { field: "targetDate", goal: 0, value: "2001-01-01" } }),
      api.patch(path, { data: { field: "title", goal: 0 } }),
      other.api.get(path),
    ]);

    expect([pastDate.status(), badEdit.status(), hidden.status()]).toEqual([422, 400, 404]);

    await expect(pastDate.json()).resolves.toMatchObject({
      error: { code: "UNPROCESSABLE_ENTITY" },
    });

    await expect(
      readBody({
        response: await api.get("/v1/me/onboarding-resume"),
        schema: onboardingResumeSchema,
      }),
    ).resolves.toStrictEqual({ resume: { draftId: draft.id, kind: "draft", prompt: goal } });

    await expect(
      readBody({
        response: await other.api.get("/v1/me/onboarding-resume"),
        schema: onboardingResumeSchema,
      }),
    ).resolves.toStrictEqual({ resume: null });

    const theirs = await other.api.post("/v1/goal-understandings", {
      data: { goal, language: "en", timeZone: "America/New_York" },
    });

    await expect(
      readBody({ response: theirs, schema: pathOnboardingDraftViewSchema, status: 202 }),
    ).resolves.toMatchObject({ status: "understanding" });

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("reads new words in a run the draft follows, and a second start follows the same run", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "understanding-run" });
    const start = { goal: `build a birdhouse ${randomUUID()}`, language: "en" };

    const response = await api.post("/v1/goal-understandings", { data: start });

    const draft = await readBody({ response, schema: pathOnboardingDraftViewSchema, status: 202 });

    expect(response.headers().location).toBe(`/v1/goal-understandings/${draft.id}`);
    expect(draft).toMatchObject({ status: "understanding", understanding: null });
    expect(draft.generationId).toEqual(expect.any(String));

    const stored = await readBody({
      response: await api.get(`/v1/goal-understandings/${draft.id}`),
      schema: pathOnboardingDraftViewSchema,
    });

    expect(stored.generationId).toBe(draft.generationId);

    const run = await api.get(`/v1/generations/${encodeURIComponent(draft.generationId ?? "")}`);

    expect(run.status()).toBe(200);

    const again = await readBody({
      response: await api.post("/v1/goal-understandings", { data: start }),
      schema: pathOnboardingDraftViewSchema,
      status: 202,
    });

    expect(again).toMatchObject({ generationId: draft.generationId, id: draft.id });

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId })),
    ).resolves.toBe(1);

    await api.dispose();
  });

  test("reads words sent again once more, counted once, when the run reading them is gone", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "understanding-gone" });
    const goal = `learn pottery ${randomUUID()}`;

    const stalled = await onboardingDraftFixture({
      prompt: goal,
      runId: `wrun_${randomUUID()}`,
      status: "understanding",
      userId,
    });

    const sent = await Promise.all([
      api.post("/v1/goal-understandings", { data: { goal, language: "en" } }),
      api.post("/v1/goal-understandings", { data: { goal, language: "en" } }),
    ]);

    const drafts = await Promise.all(
      sent.map((response) =>
        readBody({ response, schema: pathOnboardingDraftViewSchema, status: 202 }),
      ),
    );

    expect(drafts.map((draft) => draft.id)).toEqual([stalled.id, stalled.id]);
    expect(drafts[0]?.generationId).not.toBe(stalled.runId);
    expect(drafts[1]?.generationId).toBe(drafts[0]?.generationId);

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId })),
    ).resolves.toBe(1);

    await api.dispose();
  });

  test("keeps the learner's own material with the draft and refuses what isn't theirs before charging", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "understanding-material" }),
      createBearerLearner({ baseURL, prefix: "understanding-material-other" }),
    ]);

    const [notes, photo, theirs] = await Promise.all([
      sourceFixture({ extractedText: "Mitosis has four phases.", kind: "upload", title: "" }),
      sourceFixture({
        kind: "upload",
        mimeType: "image/png",
        ownerId: userId,
        readState: "read",
        title: "Blurry notes",
        visibility: "private",
      }),
      sourceFixture({ extractedText: "Their notes", kind: "upload", title: "Their notes" }),
    ]);

    await Promise.all([
      learnerSourceFixture({ sourceId: notes.id, userId }),
      learnerSourceFixture({ sourceId: photo.id, userId }),
      learnerSourceFixture({ sourceId: theirs.id, userId: other.userId }),
    ]);

    const goal = `test on Friday ${randomUUID()}`;

    const path = "/v1/onboarding/material";

    const saved = await readBody({
      response: await api.put(path, { data: { revision: null, sourceIds: [notes.id] } }),
      schema: startMaterialSchema,
    });

    expect(saved.revision).not.toBeNull();

    const restored = await readBody({ response: await api.get(path), schema: startMaterialSchema });

    expect(restored).toStrictEqual(saved);

    const refused = await api.post("/v1/goal-understandings", {
      data: { goal, language: "en", materialIntent: "exam", sourceIds: [theirs.id, notes.id] },
    });

    expect(refused.status()).toBe(422);

    await expect(refused.json()).resolves.toMatchObject({
      error: { code: "MATERIAL_UNAVAILABLE", details: { sourceIds: [theirs.id] } },
    });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, userId)),
    ).resolves.toBe(0);

    const response = await api.post("/v1/goal-understandings", {
      data: {
        goal,
        language: "en",
        materialIntent: "exam",
        sourceIds: restored.sources.map(({ id }) => id),
      },
    });

    const draft = await readBody({ response, schema: pathOnboardingDraftViewSchema, status: 202 });

    expect(draft).toMatchObject({
      materialIntent: "exam",
      materialMissing: false,
      sources: [{ id: notes.id, readStatus: "readable", title: "" }],
      status: "understanding",
    });

    const cleared = await readBody({
      response: await api.put(path, { data: { revision: restored.revision, sourceIds: [] } }),
      schema: startMaterialSchema,
    });

    expect(cleared.sources).toEqual([]);

    const stale = await api.put(path, {
      data: { revision: restored.revision, sourceIds: [notes.id] },
    });

    expect(stale.status()).toBe(409);

    await expect(
      readBody({
        response: await api.get(`/v1/goal-understandings/${draft.id}`),
        schema: pathOnboardingDraftViewSchema,
      }),
    ).resolves.toMatchObject({ materialIntent: "exam", sources: [{ id: notes.id }] });

    const edited = await api.post("/v1/goal-understandings", {
      data: {
        goal: `Biology test tomorrow ${randomUUID()}`,
        language: "en",
        materialIntent: "exam",
        sourceIds: [photo.id],
      },
    });

    const editedDraft = await readBody({
      response: edited,
      schema: pathOnboardingDraftViewSchema,
      status: 202,
    });

    const reopened = await readBody({
      response: await api.get(`/v1/goal-understandings/${editedDraft.id}`),
      schema: pathOnboardingDraftViewSchema,
    });

    expect(reopened).toMatchObject({
      materialIntent: "exam",
      materialMissing: false,
      sources: [{ id: photo.id, readStatus: "unreadable", title: "Blurry notes" }],
    });

    const resubmitted = await api.post("/v1/goal-understandings", {
      data: {
        goal: `Mitosis test tomorrow ${randomUUID()}`,
        language: "en",
        materialIntent: reopened.materialIntent,
        sourceIds: reopened.sources.map(({ id }) => id),
      },
    });

    await expect(
      readBody({ response: resubmitted, schema: pathOnboardingDraftViewSchema, status: 202 }),
    ).resolves.toMatchObject({
      materialIntent: "exam",
      sources: [{ id: photo.id, readStatus: "unreadable" }],
    });

    const intentAlone = await api.post("/v1/goal-understandings", {
      data: { goal, language: "en", materialIntent: "exam" },
    });

    expect(intentAlone.status()).toBe(400);

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("starts a draft's run again after it failed", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "understanding-retry" });

    const failed = await onboardingDraftFixture({
      prompt: `learn pottery ${randomUUID()}`,
      runId: `wrun_${randomUUID()}`,
      status: "failed",
      userId,
    });

    const started = await readBody({
      response: await api.post(`/v1/goal-understandings/${failed.id}/generations`),
      schema: pathOnboardingDraftViewSchema,
      status: 202,
    });

    expect(started.status).toBe("understanding");
    expect(started.generationId).not.toBe(failed.runId);

    await expect(
      db.query.onboardingDrafts.findFirst({ where: { id: failed.id } }).then(foundRow),
    ).resolves.toMatchObject({ runId: started.generationId });

    await api.dispose();
  });
});
