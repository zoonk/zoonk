import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { getAuthTables } from "better-auth/db";
import { describe, expect, it } from "vitest";
import { auth } from "./auth";

const HOUR_MS = 60 * 60 * 1000;
const inAnHour = () => new Date(Date.now() + HOUR_MS);

async function createUser() {
  const id = randomUUID();
  await prisma.orm.public.User.create({ email: `adapter-${id}@example.test`, id, name: "Learner" });
  return id;
}

async function createClient() {
  const { adapter } = await auth.$context;
  const clientId = `client-${randomUUID()}`;

  const client = await adapter.create<Record<string, unknown>>({
    data: {
      clientId,
      createdAt: new Date(),
      redirectUris: ["https://a.example.test/back", 'https://b.example.test/"quoted",back'],
      updatedAt: new Date(),
    },
    model: "oauthClient",
  });

  return { client, clientId };
}

describe("Better Auth on our database", () => {
  it("has every table and column Better Auth's plugins use", async () => {
    const { options } = await auth.$context;

    const models: Record<string, { fields: Record<string, unknown> } | undefined> =
      prisma.contract.domain.namespaces.public.models;

    const missing = Object.entries(getAuthTables(options)).flatMap(
      ([key, { fields, modelName }]) => {
        const name = modelName || key;
        const model = models[`${name.charAt(0).toUpperCase()}${name.slice(1)}`];

        return model
          ? Object.entries(fields)
              .map(([field, { fieldName }]) => fieldName ?? field)
              .filter((field) => !(field in model.fields))
              .map((field) => `${name}.${field}`)
          : [name];
      },
    );

    expect(missing).toStrictEqual([]);
  });

  it("lets only one of two requests use a sign-in code", async () => {
    const { adapter } = await auth.$context;
    const identifier = `sign-in-otp-${randomUUID()}`;
    await prisma.orm.public.Verification.create({ expiresAt: inAnHour(), identifier, value: "1" });

    const use = () =>
      adapter.consumeOne({
        model: "verification",
        where: [{ field: "identifier", value: identifier }],
      });

    const used = await Promise.all([use(), use(), use(), use()]);

    expect(used.filter((row) => row !== null)).toHaveLength(1);
  });

  it("counts every one of several attempts at once, and none past the limit", async () => {
    const { adapter } = await auth.$context;
    const key = `limit-${randomUUID()}`;
    await prisma.orm.public.RateLimit.create({ count: 0, key, lastRequest: 1n });

    const attempts = await Promise.all(
      Array.from({ length: 6 }, () =>
        adapter.incrementOne({
          increment: { count: 1 },
          model: "rateLimit",
          set: { lastRequest: Date.now() },
          where: [
            { field: "key", value: key },
            { field: "count", operator: "lt", value: 4 },
          ],
        }),
      ),
    );

    expect(attempts.filter((row) => row !== null)).toHaveLength(4);

    await expect(prisma.orm.public.RateLimit.where({ key }).first()).resolves.toMatchObject({
      count: 4,
    });
  });

  it("never shows a store's subscription to the website checkout", async () => {
    const { adapter } = await auth.$context;
    const userId = await createUser();

    await prisma.orm.public.Subscription.create({
      plan: "plus",
      provider: "apple",
      providerSubscriptionId: randomUUID(),
      referenceId: userId,
      status: "active",
      userId,
    });

    const where = [{ field: "referenceId", value: userId }];

    await expect(adapter.findMany({ model: "subscription", where })).resolves.toStrictEqual([]);

    await expect(
      adapter.updateMany({ model: "subscription", update: { status: "canceled" }, where }),
    ).resolves.toBe(0);
  });

  it("ends a replaced login's access tokens, and only those", async () => {
    const { adapter } = await auth.$context;
    const [userId, { clientId }] = await Promise.all([createUser(), createClient()]);

    const [replaced, other] = await Promise.all(
      ["replaced", "other"].map(async (name) => {
        const refresh = await prisma.orm.public.OauthRefreshToken.create({
          clientId,
          expiresAt: inAnHour(),
          token: `${name}-${randomUUID()}`,
          userId,
        });

        await prisma.orm.public.OauthAccessToken.create({
          clientId,
          expiresAt: inAnHour(),
          refreshId: refresh.id,
          token: `${name}-access-${randomUUID()}`,
          userId,
        });

        return refresh.id;
      }),
    );

    const rotate = () =>
      adapter.incrementOne({
        increment: {},
        model: "oauthRefreshToken",
        set: { revoked: new Date(), rotatedAt: new Date() },
        where: [
          { field: "id", value: replaced! },
          { field: "revoked", value: null },
        ],
      });

    const rotations = await Promise.all([rotate(), rotate()]);

    expect(rotations.filter((row) => row !== null)).toHaveLength(1);

    const left = await prisma.orm.public.OauthAccessToken.where({ userId })
      .select("refreshId")
      .all();

    expect(left).toStrictEqual([{ refreshId: other }]);
  });

  it("keeps an AI app's lists as written, and reads one never written as empty", async () => {
    const { adapter } = await auth.$context;
    const { client, clientId } = await createClient();

    const found = await adapter.findOne({
      model: "oauthClient",
      where: [{ field: "clientId", value: clientId }],
    });

    for (const row of [client, found]) {
      expect(row).toMatchObject({
        contacts: [],
        redirectUris: ["https://a.example.test/back", 'https://b.example.test/"quoted",back'],
      });
    }
  });
});
