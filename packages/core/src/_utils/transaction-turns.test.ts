import { randomUUID } from "node:crypto";
import { db, matching, tables } from "@zoonk/db";
import { observeDatabaseQueries } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";

function makeSubscriber(name: string) {
  return { email: `${name}-${randomUUID()}@example.com`, locale: "en", source: "blog" } as const;
}

describe("a transaction's one connection", () => {
  it("runs what's asked side by side one after another", async () => {
    const rows = ["a", "b", "c"].map((name) => makeSubscriber(name));

    const { overlaps, result } = await observeDatabaseQueries(() =>
      db.transaction((tx) =>
        Promise.all(
          rows.map(async (row) => {
            const [saved] = await tx.insert(tables.newsletterSubscribers).values(row).returning();
            return saved?.email;
          }),
        ),
      ),
    );

    expect(overlaps).toStrictEqual([]);
    expect(result).toStrictEqual(rows.map(({ email }) => email));
  });

  it("saves nothing one of several writes sends after another one failed", async () => {
    const first = makeSubscriber("first");
    const last = makeSubscriber("last");
    const failed = Promise.withResolvers<null>();
    const late = Promise.withResolvers<null>();

    const saving = db.transaction((tx) => {
      const slow = async () => {
        await tx.insert(tables.newsletterSubscribers).values(first);
        await failed.promise;
        await tx.insert(tables.newsletterSubscribers).values(last);
        return null;
      };

      const writing = slow();
      writing.then(late.resolve, late.reject);
      return Promise.all([writing, Promise.reject(new Error("Out of stock"))]);
    });

    await expect(saving).rejects.toThrow("Out of stock");

    failed.resolve(null);

    await expect(late.promise).rejects.toMatchObject({ cause: { message: /has ended/u } });

    await expect(
      db.$count(
        tables.newsletterSubscribers,
        matching.newsletterSubscribers({ email: { in: [first.email, last.email] } }),
      ),
    ).resolves.toBe(0);
  });
});
