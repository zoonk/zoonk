import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { databaseSchema } from "@zoonk/db/database-schema";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { signInStaff, staffRequest } from "./_test-utils/requests";
import { GET as getModels } from "./models/route";
import { POST as countRecords } from "./records/count/route";
import { POST as getRecord } from "./records/get/route";
import { POST as listRecords } from "./records/list/route";

const listResponse = z.object({
  hasMore: z.boolean(),
  records: z.array(z.record(z.string(), z.unknown())),
});

function get(body: unknown) {
  return getRecord(staffRequest({ body, path: "/staff/records/get" }));
}

function list(body: unknown) {
  return listRecords(staffRequest({ body, path: "/staff/records/list" }));
}

function count(body: unknown) {
  return countRecords(staffRequest({ body, path: "/staff/records/count" }));
}

describe("staff record routes", () => {
  it("never exposes credential models in model discovery, get, list or count", async () => {
    await signInStaff();
    const response = await getModels();

    expect(response.status).toBe(200);

    const body = z
      .object({
        models: z.array(
          z.object({
            fields: z.array(z.object({ name: z.string(), values: z.array(z.string()).optional() })),
            name: z.string(),
          }),
        ),
      })
      .parse(await response.json());

    const excluded = databaseSchema.models.filter(
      (model) =>
        model.name.startsWith("Oauth") ||
        ["DeviceCode", "Verification", "RestoreKey"].includes(model.name),
    );

    await Promise.all(
      excluded.map(async (model) => {
        expect(body.models.map((entry) => entry.name)).not.toContain(model.name);

        const responses = await Promise.all([
          get({ id: randomUUID(), model: model.name }),
          list({ model: model.name }),
          count({ model: model.name }),
        ]);

        expect(responses.map((entry) => entry.status)).toStrictEqual([400, 400, 400]);
      }),
    );

    const session = body.models.find((model) => model.name === "Session");

    expect(session?.fields.map((field) => field.name)).not.toContain("token");

    expect(body.models.find((model) => model.name === "FollowUp")?.fields).toContainEqual(
      expect.objectContaining({ name: "kind", values: expect.arrayContaining(["refreshPath"]) }),
    );
  });

  it("strips stored credentials from actual account, session and subscription rows", async () => {
    const { accessToken, user } = await signInStaff();
    const account = foundRow(await db.query.accounts.findFirst({ where: { userId: user.id } }));

    const secrets = ["access", "refresh", "id", "purchase"].map(
      (kind) => `${kind}-${randomUUID()}`,
    );

    await db
      .update(tables.accounts)
      .set({ accessToken: secrets[0], idToken: secrets[2], refreshToken: secrets[1] })
      .where(eq(tables.accounts.id, account.id));

    const session = foundRow(await db.query.sessions.findFirst({ where: { userId: user.id } }));

    const subscription = foundRow(
      await db
        .insert(tables.subscriptions)
        .values({
          plan: "plus",
          provider: "google",
          providerSubscriptionId: secrets[3],
          referenceId: user.id,
          status: "active",
          userId: user.id,
        })
        .returning(),
    );

    const responses = await Promise.all([
      get({ id: account.id, model: "Account" }),
      list({ model: "Account", where: [{ field: "userId", op: "eq", value: user.id }] }),
      get({ id: session.id, model: "Session" }),
      get({ id: subscription.id, model: "Subscription" }),
    ]);

    expect(responses.map((response) => response.status)).toStrictEqual([200, 200, 200, 200]);

    const bodies: unknown[] = await Promise.all(responses.map((response) => response.json()));
    const text = JSON.stringify(bodies);

    for (const secret of [...secrets, user.password, session.token, accessToken]) {
      expect(text).not.toContain(secret);
    }

    expect(bodies[0]).toMatchObject({ record: { accountId: user.id, userId: user.id } });
    expect(bodies[0]).not.toHaveProperty("record.password");
    expect(bodies[2]).not.toHaveProperty("record.token");
    expect(bodies[3]).not.toHaveProperty("record.providerSubscriptionId");
  });

  it("caps pages at 100 and preserves hasMore and ordering across offsets", async () => {
    await signInStaff();
    const name = `staff-page-${randomUUID()}`;

    await db
      .insert(tables.users)
      .values(Array.from({ length: 101 }, () => ({ email: `${randomUUID()}@example.test`, name })));

    const where = [{ field: "name", op: "eq", value: name }];

    const body = {
      limit: 100,
      model: "User",
      orderBy: { direction: "desc", field: "email" },
      where,
    };

    const [first, last, defaultPage, total, tooMany] = await Promise.all([
      list(body),
      list({ ...body, offset: 100 }),
      list({ model: "User", where }),
      count({ model: "User", where }),
      list({ ...body, limit: 101 }),
    ]);

    expect([
      first.status,
      last.status,
      defaultPage.status,
      total.status,
      tooMany.status,
    ]).toStrictEqual([200, 200, 200, 200, 400]);

    const firstPage = listResponse.parse(await first.json());
    const lastPage = listResponse.parse(await last.json());

    expect(firstPage.records).toHaveLength(100);
    expect(firstPage.hasMore).toBe(true);
    expect(lastPage.records).toHaveLength(1);
    expect(lastPage.hasMore).toBe(false);

    const records = [...firstPage.records, ...lastPage.records];

    expect(new Set(records.map((record) => record.id)).size).toBe(101);

    const emails = records.map((record) => z.string().parse(record.email));

    expect(emails).toStrictEqual(emails.toSorted().toReversed());
    expect(listResponse.parse(await defaultPage.json()).records).toHaveLength(20);
    await expect(total.json()).resolves.toStrictEqual({ count: 101 });
  });
});
