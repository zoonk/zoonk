import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { signInStaff, staffRequest } from "./_test-utils/requests";
import { POST as searchUsers } from "./users/search/route";

function search({ query, limit }: { query: string; limit?: number }) {
  return searchUsers(staffRequest({ body: { limit, query }, path: "/staff/users/search" }));
}

describe("staff user routes", () => {
  it("shares Admin's substring rule and preserves limits and whitespace", async () => {
    await signInStaff();
    const marker = randomUUID().slice(0, 8);

    const [nameMatch, emailMatch, usernameMatch] = await Promise.all([
      userFixture({ name: `Before ${marker} after` }),
      userFixture({ email: `before${marker}after@example.test` }),
      userFixture(),
    ]);

    await db
      .update(tables.users)
      .set({ username: `before${marker}after` })
      .where(eq(tables.users.id, usernameMatch.id));

    const response = await search({ query: marker.toUpperCase() });

    expect(response.status).toBe(200);

    const body = z
      .object({ users: z.array(z.object({ id: z.string() })) })
      .parse(await response.json());

    expect(body.users.map((user) => user.id).toSorted()).toStrictEqual(
      [nameMatch.id, emailMatch.id, usernameMatch.id].toSorted(),
    );

    const spaced = await search({ query: ` ${marker} ` });

    await expect(spaced.json()).resolves.toMatchObject({
      users: [expect.objectContaining({ id: nameMatch.id })],
    });

    const limited = await search({ limit: 1, query: marker });

    await expect(limited.json()).resolves.toMatchObject({ users: [expect.any(Object)] });

    const oversized = await search({ limit: 101, query: marker });

    expect(oversized.status).toBe(400);
  });
});
