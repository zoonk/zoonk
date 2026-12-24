import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { closeDatabase, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import {
  researchResourceSchema,
  researchStartSchema,
} from "../src/lib/openapi/schemas/research-sources";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";
import { privateUploadFixture } from "./helpers/sources";

function examGoalWaitingForNotice(userId: string) {
  return goalFixture({
    kind: "exam",
    researchUploadReason: "noOfficialSource",
    title: "Concurso TCDF",
    userId,
  });
}

test.describe("Research upload requests API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("requires authentication", async () => {
    const api = await request.newContext({ baseURL });
    const path = `/v1/goals/${randomUUID()}/upload-request`;

    const response = await api.delete(path);

    expect(response.status()).toBe(401);

    await api.dispose();
  });

  test("allows only the learner to dismiss the upload request", async () => {
    const [learner, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "upload-ask" }),
      createBearerLearner({ baseURL, prefix: "upload-ask-other" }),
    ]);

    const goal = await examGoalWaitingForNotice(learner.userId);
    const path = `/v1/goals/${goal.id}/upload-request`;

    const hiddenDismissal = await other.api.delete(path);

    expect(hiddenDismissal.status()).toBe(404);

    const dismissal = await learner.api.delete(path);

    expect(dismissal.status()).toBe(204);

    await Promise.all([learner.api.dispose(), other.api.dispose()]);
  });

  test("requires newly readable material to answer a reopened upload request", async () => {
    const learner = await createBearerLearner({ baseURL, prefix: "upload-unreadable" });

    const [goal, photo, priorUpload] = await Promise.all([
      examGoalWaitingForNotice(learner.userId),
      sourceFixture({
        kind: "upload",
        mimeType: "image/png",
        ownerId: learner.userId,
        readState: "read",
        title: "Blurry notes",
        visibility: "private",
      }),
      privateUploadFixture({ ownerId: learner.userId }),
    ]);

    await Promise.all([
      learnerSourceFixture({ sourceId: photo.id, userId: learner.userId }),
      learnerSourceFixture({ sourceId: priorUpload.id, userId: learner.userId }),
    ]);

    await db
      .insert(tables.goalSources)
      .values({
        answeredAt: new Date(),
        goalId: goal.id,
        origin: "upload",
        sourceId: priorUpload.id,
      });

    const data = { goalId: goal.id, sourceIds: [priorUpload.id, photo.id] };
    const refused = await learner.api.post("/v1/research", { data });

    expect(refused.status()).toBe(422);
    await expect(refused.json()).resolves.toMatchObject({ error: { code: "UPLOAD_UNREADABLE" } });

    await expect(
      db.$count(tables.goalSources, matching.goalSources({ goalId: goal.id, sourceId: photo.id })),
    ).resolves.toBe(0);

    await db
      .update(tables.sources)
      .set({ readState: "owed" })
      .where(eq(tables.sources.id, photo.id));

    const accepted = await readBody({
      response: await learner.api.post("/v1/research", { data }),
      schema: researchStartSchema,
      status: 202,
    });

    await db
      .update(tables.sources)
      .set({ readState: "read" })
      .where(eq(tables.sources.id, photo.id));

    await expect
      .poll(async () => {
        const run = await readBody({
          response: await learner.api.get(`/v1/research/${accepted.id}`),
          schema: researchResourceSchema,
        });

        return run.result;
      })
      .toEqual({ reason: "noOfficialSource", status: "needsUpload" });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ researchRunId: null, researchUploadReason: "noOfficialSource" });

    const replay = await learner.api.post("/v1/research", {
      data: { goalId: goal.id, sourceIds: [photo.id] },
    });

    expect(replay.status()).toBe(422);

    await learner.api.dispose();
  });

  test("answers the ask with the learner's upload and starts research with it", async () => {
    const [learner, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "upload-answer" }),
      createBearerLearner({ baseURL, prefix: "upload-answer-other" }),
    ]);

    const [goal, upload, othersUpload] = await Promise.all([
      examGoalWaitingForNotice(learner.userId),
      privateUploadFixture({ ownerId: learner.userId }),
      privateUploadFixture({ ownerId: other.userId }),
    ]);

    await Promise.all([
      learnerSourceFixture({ goalId: goal.id, sourceId: upload.id, userId: learner.userId }),
      learnerSourceFixture({ sourceId: othersUpload.id, userId: other.userId }),
    ]);

    const refused = await learner.api.post("/v1/research", {
      data: { goalId: goal.id, sourceIds: [othersUpload.id] },
    });

    expect(refused.status()).toBe(404);

    const started = await learner.api.post("/v1/research", {
      data: { goalId: goal.id, sourceIds: [upload.id] },
    });

    expect(started.status()).toBe(202);

    const research = researchStartSchema.parse(await started.json());

    expect(research).toMatchObject({ result: null });

    const anonymous = await request.newContext({ baseURL });

    const run = await readBody({
      response: await anonymous.get(`/v1/research/${research.id}`),
      schema: researchResourceSchema,
    });

    expect(run.id).toBe(research.id);

    await anonymous.dispose();

    const link = await db.query.goalSources.findFirst({
      where: { goalId: goal.id, sourceId: upload.id },
    });

    expect(link).toMatchObject({ answeredAt: expect.any(Date), origin: "upload" });

    const again = await learner.api.post("/v1/research", {
      data: { goalId: goal.id, sourceIds: [upload.id] },
    });

    expect(again.status()).toBe(409);

    await Promise.all([learner.api.dispose(), other.api.dispose()]);
  });
});
