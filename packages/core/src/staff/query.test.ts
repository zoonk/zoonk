import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { staffCredentialPolicy } from "./policy";
import { countStaffRecords, getStaffRecord, listStaffRecords } from "./records";

const { excludedModels, strippedFields } = staffCredentialPolicy;

// The API route suite verifies real CLI tokens; these tests isolate scalar queries.
vi.mock("./get-staff-actor", () => ({
  getStaffActor: async () => ({ clientId: "zoonk-cli", status: "ready", userId: "staff-fixture" }),
}));

describe("staff scalar queries", () => {
  it("keeps the goal's audience judgment internals out of staff records", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      audienceClaimId: "private-claim",
      audienceEvidenceHash: "private-evidence",
      userId: user.id,
    });

    const result = await getStaffRecord({ id: goal.id, model: "Goal" });

    expect(result).toMatchObject({ record: { id: goal.id }, status: "ready" });
    expect(JSON.stringify(result)).not.toContain("private-claim");
    expect(JSON.stringify(result)).not.toContain("private-evidence");
  });

  it("refuses every excluded model and every stripped field for filters and ordering", async () => {
    await Promise.all(
      excludedModels.map(async (model) => {
        await expect(getStaffRecord({ id: randomUUID(), model })).resolves.toMatchObject({
          status: "invalid",
        });

        await expect(listStaffRecords({ model })).resolves.toMatchObject({ status: "invalid" });
        await expect(countStaffRecords({ model })).resolves.toMatchObject({ status: "invalid" });
      }),
    );

    await Promise.all(
      Object.entries(strippedFields).flatMap(([model, fields]) =>
        fields.map(async (field) => {
          const input = { model, where: [{ field, op: "eq", value: "never-log-this-value" }] };

          await expect(countStaffRecords(input)).resolves.toMatchObject({
            message: expect.stringContaining("not readable"),
            status: "invalid",
          });

          await expect(listStaffRecords(input)).resolves.toMatchObject({ status: "invalid" });

          await expect(
            listStaffRecords({ model, orderBy: { direction: "asc", field } }),
          ).resolves.toMatchObject({ status: "invalid" });
        }),
      ),
    );
  });

  it.each([
    { field: "lastRequest", model: "RateLimit", value: "not-a-number" },
    { field: "id", model: "User", value: "not-a-uuid" },
    { field: "createdAt", model: "User", value: "not-a-date" },
    { field: "emailVerified", model: "User", value: "not-a-boolean" },
    { field: "kind", model: "FollowUp", value: "not-a-kind" },
    { field: "costUsd", model: "AiCall", value: "not-a-number" },
    { field: "input", model: "FollowUp", value: "not-json" },
  ])("rejects a bad $model.$field value before the query", async ({ field, model, value }) => {
    await expect(
      countStaffRecords({ model, where: [{ field, op: "eq", value }] }),
    ).resolves.toMatchObject({
      message: expect.stringContaining(`Invalid value for ${field}. Expected`),
      status: "invalid",
    });
  });

  it("coerces CLI string values and membership arrays to their scalar types", async () => {
    const rate = foundRow(
      await db
        .insert(tables.rateLimits)
        .values({ count: 7, key: randomUUID(), lastRequest: 99n })
        .returning(),
    );

    await expect(
      countStaffRecords({
        model: "RateLimit",
        where: [
          { field: "id", op: "eq", value: rate.id },
          { field: "count", op: "in", value: ["6", "7"] },
          { field: "lastRequest", op: "gt", value: "98" },
        ],
      }),
    ).resolves.toMatchObject({ count: 1, status: "ready" });

    const user = await userFixture();

    await expect(
      countStaffRecords({
        model: "User",
        where: [
          { field: "id", op: "eq", value: user.id },
          { field: "emailVerified", op: "eq", value: "false" },
          { field: "createdAt", op: "gt", value: "2020-01-01" },
        ],
      }),
    ).resolves.toMatchObject({ count: 1, status: "ready" });
  });

  it("supports JSON equality and enum values without interpreting nested filters", async () => {
    const user = await userFixture();
    const input = { nested: { contains: "just data" }, values: [true, 3, null] };

    const row = foundRow(
      await db
        .insert(tables.followUps)
        .values({ input, key: randomUUID(), kind: "refreshPath", userId: user.id })
        .returning(),
    );

    const where = [
      { field: "userId", op: "eq", value: user.id },
      { field: "kind", op: "eq", value: "refreshPath" },
      { field: "input", op: "eq", value: JSON.stringify(input) },
    ];

    await expect(countStaffRecords({ model: "FollowUp", where })).resolves.toMatchObject({
      count: 1,
      status: "ready",
    });

    await expect(getStaffRecord({ id: row.id, model: "FollowUp" })).resolves.toMatchObject({
      record: { input },
      status: "ready",
    });
  });
});
