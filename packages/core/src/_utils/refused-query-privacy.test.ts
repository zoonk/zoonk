import { randomUUID } from "node:crypto";
import { inspect } from "node:util";
import { type TransactionClient, db, isUniqueConstraintError, sql, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";

type Save = (write: (client: TransactionClient) => Promise<unknown>) => Promise<unknown>;

const WAYS: { name: string; save: Save }[] = [
  { name: "on its own", save: (write) => write(db) },
  { name: "in a transaction", save: (write) => db.transaction(write) },
];

describe("a query the database refuses", () => {
  // A server prints an error nobody caught whole, so a learner's words would stay in its logs.
  it.each(WAYS)("carries none of the values it was saving, $name", async ({ save }) => {
    const email = `private-${randomUUID()}@example.com`;
    const row = { email, locale: "en", source: "blog" } as const;
    await db.insert(tables.newsletterSubscribers).values(row);

    const refused: unknown = await save(async (client) => {
      await client.insert(tables.newsletterSubscribers).values(row);
    }).catch((error: unknown) => error);

    expect(isUniqueConstraintError(refused)).toBe(true);
    expect(inspect(refused, { depth: null })).not.toContain(email);
  });

  it.each([
    { code: "22007", type: "date" },
    { code: "22P02", type: "integer" },
    { code: "22P02", type: "uuid" },
    { code: "22P02", type: "jsonb" },
  ])("quotes nothing of text that isn't $type", async ({ code, type }) => {
    const refused: unknown = await db
      .execute(sql`select ${'{"she said "she might\nleave"'}::${sql.raw(type)}`)
      .catch((error: unknown) => error);

    const printed = inspect(refused, { depth: null });

    expect(printed).toContain(code);
    expect(printed).not.toMatch(/she|leave/u);
  });
});
