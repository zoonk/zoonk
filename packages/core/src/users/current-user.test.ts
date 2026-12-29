import { randomUUID } from "node:crypto";
import { checkPageWordRows } from "@zoonk/ai/tasks/people/check-page-words";
import { auth } from "@zoonk/auth";
import { NAME_MAX_LENGTH, NAME_TOO_LONG_ERROR_CODE } from "@zoonk/auth/name-rules";
import { type User, db, eq, foundRow, tables } from "@zoonk/db";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { revalidateTag } from "next/cache";
import { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toCookieHeaders } from "../../../auth/src/_test-utils/cookie-headers";
import { getPersonNameCacheTag, getUserSessionCacheTag } from "../cache/tags";
import {
  getCurrentUser,
  getUsernameAvailability,
  suggestCurrentUsername,
  updateCurrentUser,
} from "./current-user";

/** Only Next's request scope is replaced; Better Auth's session, endpoint and database hooks run. */
vi.unmock("./get-session");
vi.mock("@zoonk/auth", () => import("../../../auth/src/testing"));

async function signIn(user: User & { password: string }) {
  const signedIn = await auth.api.signInEmail({
    body: { email: user.email, password: user.password },
    returnHeaders: true,
  });

  const requestHeaders = toCookieHeaders(signedIn.headers);
  vi.mocked(headers).mockResolvedValue(requestHeaders);

  return { headers: requestHeaders, token: signedIn.response.token };
}

function passAll(rows: readonly string[]) {
  return { refused: rows.map(() => false), runs: [], systemPrompt: "" };
}

function newName(word: string) {
  return `${word}_${randomUUID().slice(0, 8)}`;
}

describe("current user", () => {
  beforeEach(() => {
    vi.spyOn(auth.api, "updateUser");
  });

  describe(getCurrentUser, () => {
    it("returns the authenticated user's public account fields", async () => {
      const [user, otherUser] = await Promise.all([userFixture(), userFixture()]);
      await signIn(user);

      const currentUser = await getCurrentUser();

      expect(currentUser).toMatchObject({
        analyticsDisabled: user.analyticsDisabled,
        email: user.email,
        id: user.id,
        name: user.name,
        username: user.username,
      });

      expect(currentUser?.id).not.toBe(otherUser.id);
      expect(currentUser).not.toHaveProperty("stripeCustomerId");
    });
  });

  describe(updateCurrentUser, () => {
    it("updates the authenticated user and expires its cached resource", async () => {
      const user = await userFixture({ name: "Before" });
      const username = `after_${randomUUID().slice(0, 8)}`;
      await signIn(user);

      const result = await updateCurrentUser({
        input: { name: "After", username: username.toUpperCase() },
      });

      expect(auth.api.updateUser).toHaveBeenCalledExactlyOnceWith({
        body: { name: "After", username },
        headers: await headers(),
      });

      expect(result).toMatchObject({ id: user.id, name: "After", username });

      expect(revalidateTag).toHaveBeenCalledWith(getUserSessionCacheTag(user.id), { expire: 0 });
      expect(revalidateTag).toHaveBeenCalledWith(getPersonNameCacheTag(username), { expire: 0 });
    });

    it("keeps the core actor and production auth writer on bearer B when cookie A is present", async () => {
      const [cookieUser, bearerUser] = await Promise.all([userFixture(), userFixture()]);
      const cookieSession = await signIn(cookieUser);
      const bearerSession = await signIn(bearerUser);
      const production = await vi.importActual<{ auth: typeof auth }>("@zoonk/auth");
      const requestHeaders = new Headers(cookieSession.headers);
      requestHeaders.set("authorization", `Bearer ${bearerSession.token}`);
      vi.spyOn(auth.api, "getSession").mockImplementation(production.auth.api.getSession);
      vi.mocked(auth.api.updateUser).mockImplementation(production.auth.api.updateUser);
      vi.mocked(headers).mockResolvedValue(requestHeaders);

      await expect(updateCurrentUser({ input: { name: "Bearer B" } })).resolves.toMatchObject({
        id: bearerUser.id,
        name: "Bearer B",
      });

      await expect(
        db.query.users.findFirst({ where: { id: cookieUser.id } }).then(foundRow),
      ).resolves.toMatchObject({ name: cookieUser.name });

      await expect(
        db.query.users.findFirst({ where: { id: bearerUser.id } }).then(foundRow),
      ).resolves.toMatchObject({ name: "Bearer B" });
    });

    it("does not write a username that has not changed", async () => {
      const fixtureUser = await userFixture({ name: "Before" });
      const username = `same_${randomUUID().slice(0, 8)}`;
      await db.update(tables.users).set({ username }).where(eq(tables.users.id, fixtureUser.id));
      await signIn(fixtureUser);

      await updateCurrentUser({ input: { name: "After", username } });

      expect(auth.api.updateUser).toHaveBeenCalledExactlyOnceWith({
        body: { name: "After" },
        headers: await headers(),
      });
    });

    it("does not write or mark a canonically unchanged username", async () => {
      const fixtureUser = await userFixture({ name: "Kept" });
      const username = `kept_${randomUUID().slice(0, 8)}`;

      const user = foundRow(
        await db
          .update(tables.users)
          .set({ username })
          .where(eq(tables.users.id, fixtureUser.id))
          .returning(),
      );

      await signIn(fixtureUser);

      await updateCurrentUser({ input: { name: "Kept", username: ` ${username.toUpperCase()} ` } });

      expect(auth.api.updateUser).not.toHaveBeenCalled();

      await expect(
        db.query.users.findFirst({ where: { id: user.id } }).then(foundRow),
      ).resolves.toMatchObject({ name: "Kept", username });
    });

    it("refuses a new name past the limit and saves one at the limit", async () => {
      const user = await userFixture({ name: "Kept" });
      await signIn(user);

      await expect(
        updateCurrentUser({ input: { name: "a".repeat(NAME_MAX_LENGTH + 1) } }),
      ).rejects.toMatchObject({ body: { code: NAME_TOO_LONG_ERROR_CODE }, statusCode: 400 });

      await expect(
        db.query.users.findFirst({ where: { id: user.id } }).then(foundRow),
      ).resolves.toMatchObject({ name: "Kept" });

      const longestName = "a".repeat(NAME_MAX_LENGTH);

      await expect(updateCurrentUser({ input: { name: longestName } })).resolves.toMatchObject({
        name: longestName,
      });
    });

    it("keeps the name chosen last, whatever order their checks end in", async () => {
      const user = await userFixture({ name: "Before" });

      await db
        .insert(tables.profiles)
        .values({ adultOn: new Date(0), publishedAt: new Date(), userId: user.id });

      await signIn(user);

      vi.mocked(checkPageWordRows)
        .mockImplementation(async ({ rows }) => passAll(rows))
        .mockImplementationOnce(async ({ rows }) => {
          await updateCurrentUser({ input: { name: "Later" } });
          return passAll(rows);
        });

      await expect(updateCurrentUser({ input: { name: "Earlier" } })).resolves.toMatchObject({
        name: "Later",
      });
    });

    it("does not mutate a user for a guest", async () => {
      await expect(updateCurrentUser({ input: { name: "No actor" } })).resolves.toBeNull();
      expect(auth.api.updateUser).not.toHaveBeenCalled();
    });

    it("does not write unchanged input or a failed Better Auth write", async () => {
      const user = await userFixture({ name: "Kept" });
      await signIn(user);
      await updateCurrentUser({ input: { name: "Kept" } });

      expect(auth.api.updateUser).not.toHaveBeenCalled();

      await expect(
        updateCurrentUser({ input: { name: "Refused", username: "!" } }),
      ).rejects.toMatchObject({ statusCode: 400 });

      await expect(
        db.query.users.findFirst({ where: { id: user.id } }).then(foundRow),
      ).resolves.toMatchObject({ name: "Kept" });
    });
  });

  describe("a username someone let go", () => {
    it("goes back to everyone when nobody could have met it", async () => {
      const [owner, minor, other] = await Promise.all([
        userFixture(),
        personFixture({ profile: { adultOn: new Date("2099-01-01"), publishedAt: null } }),
        userFixture(),
      ]);

      const tried = newName("tried");
      await signIn(owner);
      await updateCurrentUser({ input: { username: tried } });
      await updateCurrentUser({ input: { username: newName("kept") } });

      await signIn(minor);
      await updateCurrentUser({ input: { username: newName("minor") } });

      await signIn(other);

      await expect(getUsernameAvailability(tried)).resolves.toMatchObject({ isAvailable: true });

      await expect(updateCurrentUser({ input: { username: tried } })).resolves.toMatchObject({
        username: tried,
      });

      await expect(getUsernameAvailability(minor.username)).resolves.toMatchObject({
        isAvailable: true,
      });

      const kept = await db.query.users.findFirst({ where: { id: owner.id } }).then(foundRow);
      await db.delete(tables.users).where(eq(tables.users.id, owner.id));

      await expect(getUsernameAvailability(kept.username ?? "")).resolves.toMatchObject({
        isAvailable: true,
      });
    });

    it("goes back to everyone once they left three others after it", async () => {
      const owner = await personFixture({ profile: { publishedAt: null } });
      const names = ["one", "two", "three", "four"].map((word) => newName(word));
      await signIn(owner);

      for (const username of names) {
        // oxlint-disable-next-line no-await-in-loop -- One rename after the other, as a person would.
        await updateCurrentUser({ input: { username } });
      }

      await signIn(await userFixture());

      await expect(getUsernameAvailability(owner.username)).resolves.toMatchObject({
        isAvailable: true,
      });

      const [first = ""] = names;

      await expect(getUsernameAvailability(first)).resolves.toMatchObject({ isAvailable: false });

      await db.delete(tables.users).where(eq(tables.users.id, owner.id));

      await expect(getUsernameAvailability(first)).resolves.toMatchObject({ isAvailable: true });
    });

    it("stays theirs once their page was public, after they rename, hide it or close the account", async () => {
      const [owner, other] = await Promise.all([
        personFixture({ profile: { publishedAt: null } }),
        userFixture(),
      ]);

      const [first, second] = [newName("first"), newName("second")];

      await signIn(owner);
      await updateCurrentUser({ input: { username: first } });
      await updateCurrentUser({ input: { username: second } });

      await expect(getUsernameAvailability(first)).resolves.toMatchObject({ isAvailable: true });

      await signIn(other);

      await expect(getUsernameAvailability(first)).resolves.toMatchObject({ isAvailable: false });

      await expect(updateCurrentUser({ input: { username: first } })).rejects.toMatchObject({
        body: { code: "USERNAME_IS_ALREADY_TAKEN" },
      });

      await signIn(owner);

      await expect(updateCurrentUser({ input: { username: first } })).resolves.toMatchObject({
        username: first,
      });

      await db.delete(tables.users).where(eq(tables.users.id, owner.id));

      await expect(
        db.update(tables.users).set({ username: first }).where(eq(tables.users.id, other.id)),
      ).rejects.toThrow();

      await expect(
        db.query.pastUsernames.findMany({
          columns: { userId: true },
          where: { username: { in: [first, second] } },
        }),
      ).resolves.toStrictEqual([{ userId: null }, { userId: null }]);
    });
  });

  describe(suggestCurrentUsername, () => {
    it("suggests a free username from the email to an account without one", async () => {
      const prefix = `setup${randomUUID().slice(0, 8)}`;

      const [user, other] = await Promise.all([
        userFixture({ email: `${prefix}@zoonk.test`, name: "" }),
        userFixture({ email: `${prefix}@other.test` }),
      ]);

      await db.update(tables.users).set({ username: prefix }).where(eq(tables.users.id, other.id));
      await signIn(user);

      await expect(suggestCurrentUsername()).resolves.toMatch(new RegExp(`^${prefix}_\\d+$`, "u"));

      expect(auth.api.updateUser).not.toHaveBeenCalled();
    });
  });
});
