import { randomUUID } from "node:crypto";
import { db, isUniqueConstraintError, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";

function makeSubscriber(name: string) {
  return { email: `${name}-${randomUUID()}@example.com`, locale: "en", source: "blog" } as const;
}

function countSaved(rows: readonly { email: string }[]) {
  return db.$count(
    tables.newsletterSubscribers,
    matching.newsletterSubscribers({ email: { in: rows.map(({ email }) => email) } }),
  );
}

describe("a transaction's one connection", () => {
  it("returns each write's own row when sent together", async () => {
    const rows = ["a", "b", "c"].map((name) => makeSubscriber(name));

    const result = await db.transaction((tx) =>
      Promise.all(
        rows.map((row) => tx.insert(tables.newsletterSubscribers).values(row).returning()),
      ),
    );

    expect(result.map(([saved]) => saved?.email)).toStrictEqual(rows.map(({ email }) => email));
  });

  it("reports the duplicate in the middle and rolls back both sides", async () => {
    const first = makeSubscriber("first");
    const last = makeSubscriber("last");

    const saving = db.transaction((tx) =>
      Promise.all(
        [first, first, last].map((row) => tx.insert(tables.newsletterSubscribers).values(row)),
      ),
    );

    await expect(saving).rejects.toSatisfy(isUniqueConstraintError);

    await expect(countSaved([first, last])).resolves.toBe(0);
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

    await expect(countSaved([first, last])).resolves.toBe(0);
  });
});
