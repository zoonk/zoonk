import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { closeDatabase, db, foundRow } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { createAuthenticatedApiContext } from "./helpers/auth";
import { createBearerStaff } from "./helpers/bearer";

const PATH = "/v1/freshness/commands";

test.describe("Freshness commands API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("is for admins only", async () => {
    const [anonymous, { apiContext }, exam] = await Promise.all([
      request.newContext({ baseURL }),
      createAuthenticatedApiContext({ baseURL, prefix: "freshness-learner" }),
      examBlueprintFixture(),
    ]);

    const data = { command: "checkNow", target: { examBlueprintId: exam.id, kind: "exam" } };

    const [signedOut, learner] = await Promise.all([
      anonymous.post(PATH, { data }),
      apiContext.post(PATH, { data }),
    ]);

    expect([signedOut.status(), learner.status()]).toStrictEqual([401, 403]);

    await Promise.all([anonymous.dispose(), apiContext.dispose()]);
  });

  test("stops an exam's or source's checks and starts a check now", async () => {
    const nextCheckAt = new Date(Date.now() + MS_PER_HOUR);

    const [{ api, postApproved }, exam, source] = await Promise.all([
      createBearerStaff({ baseURL, prefix: "freshness-admin" }),
      examBlueprintFixture({ nextCheckAt }),
      sourceFixture({ nextCheckAt }),
    ]);

    const stopExam = { command: "stop", target: { examBlueprintId: exam.id, kind: "exam" } };
    const unsigned = await api.post(PATH, { data: stopExam });

    expect(unsigned.status()).toBe(428);

    await expect(
      db.query.examBlueprints.findFirst({ where: { id: exam.id } }).then(foundRow),
    ).resolves.toMatchObject({ nextCheckAt });

    const [stoppedExam, stoppedSource, checked, unknown] = await Promise.all([
      postApproved(PATH, stopExam),
      postApproved(PATH, { command: "stop", target: { kind: "source", sourceId: source.id } }),
      postApproved(PATH, { command: "checkNow", target: { kind: "source", sourceId: source.id } }),
      postApproved(PATH, {
        command: "checkNow",
        target: { examBlueprintId: randomUUID(), kind: "exam" },
      }),
    ]);

    expect(await stoppedExam.json()).toStrictEqual({ status: "stopped" });
    expect(await stoppedSource.json()).toStrictEqual({ status: "stopped" });
    expect(await checked.json()).toStrictEqual({ status: "started" });
    expect(unknown.status()).toBe(404);

    await expect(
      db.query.examBlueprints.findFirst({ where: { id: exam.id } }).then(foundRow),
    ).resolves.toMatchObject({ nextCheckAt: null });

    await api.dispose();
  });

  test("reads an exam's notice again on an admin's request, never a source's", async () => {
    const [{ api, postApproved }, exam, source] = await Promise.all([
      createBearerStaff({ baseURL, prefix: "freshness-read-again" }),
      examBlueprintFixture(),
      sourceFixture(),
    ]);

    const [readExam, readSource, unknown] = await Promise.all([
      postApproved(PATH, {
        command: "readAgain",
        target: { examBlueprintId: exam.id, kind: "exam" },
      }),
      postApproved(PATH, { command: "readAgain", target: { kind: "source", sourceId: source.id } }),
      postApproved(PATH, {
        command: "readAgain",
        target: { examBlueprintId: randomUUID(), kind: "exam" },
      }),
    ]);

    expect(await readExam.json()).toStrictEqual({ status: "started" });
    expect([readSource.status(), unknown.status()]).toStrictEqual([400, 404]);

    await api.dispose();
  });
});
