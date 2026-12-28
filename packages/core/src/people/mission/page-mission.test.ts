import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { checkShownWords } from "../profile/_utils/public-edits";
import { removePageRow } from "../profile/remove";
import { addPageRole } from "../profile/roles";
import { saveOwnPageDetails } from "../profile/save-details";
import { loadPageMission } from "./load-page-mission";
import { skipPageMission } from "./skip-page-mission";

/** What checks words is a model, which these tests don't run. */
vi.mock("../profile/_utils/public-edits", () => ({ checkShownWords: vi.fn() }));

const OWN_PHOTO = `https://${PUBLIC_IMAGE_HOSTS[0]}/people/ana.webp`;

async function learnerFixture() {
  const user = await userFixture();
  mockSession(user.id);
  await learningEventFixture({ userId: user.id });
  return user;
}

function read(userId: string, now = new Date()) {
  return loadPageMission({ now, userId });
}

async function addWork() {
  const id = randomUUID();

  await addPageRole({
    ended: null,
    id,
    isCurrent: true,
    kind: "work",
    line: null,
    organizationId: null,
    placeName: "Real Hospital Português",
    started: null,
    title: "Nursing technician",
  });

  return id;
}

function addPhoto(userId: string) {
  return db.update(tables.users).set({ image: OWN_PHOTO }).where(eq(tables.users.id, userId));
}

describe("the mission to fill one's own page", () => {
  beforeEach(() => {
    vi.mocked(checkShownWords).mockReset().mockResolvedValue({ status: "passed" });
  });

  it("is offered to an account from its first finished lesson, never to a guest", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await expect(read(user.id)).resolves.toBeNull();

    await learningEventFixture({ userId: user.id });

    await expect(read(user.id)).resolves.toStrictEqual({
      steps: [
        { isDone: false, key: "work" },
        { isDone: false, key: "line" },
        { isDone: false, key: "photo" },
        { isDone: false, key: "publish" },
      ],
    });

    const guest = await userFixture();
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));
    mockGuestSession(guest.id);
    await learningEventFixture({ userId: guest.id });

    await expect(read(guest.id)).resolves.toBeNull();
    await expect(skipPageMission()).resolves.toStrictEqual({ status: "accountNeeded" });
  });

  it("counts only a photo of theirs, never the one Google sent", async () => {
    const user = await learnerFixture();

    await db
      .update(tables.users)
      .set({ image: "https://lh3.googleusercontent.com/a/ana" })
      .where(eq(tables.users.id, user.id));

    const before = await read(user.id);
    await addPhoto(user.id);
    const after = await read(user.id);

    expect(before?.steps).toContainEqual({ isDone: false, key: "photo" });
    expect(after?.steps).toContainEqual({ isDone: true, key: "photo" });
  });

  it("has no publishing for someone who isn't an adult yet, and ends without it, for good", async () => {
    const user = await learnerFixture();
    await addPhoto(user.id);

    await db
      .insert(tables.profiles)
      .values({ adultOn: new Date("2099-01-01T00:00:00Z"), userId: user.id });

    const roleId = await addWork();
    const mission = await read(user.id);

    expect(mission?.steps).toStrictEqual([
      { isDone: true, key: "work" },
      { isDone: false, key: "line" },
      { isDone: true, key: "photo" },
    ]);

    await saveOwnPageDetails({ line: "Student" });

    await expect(read(user.id)).resolves.toBeNull();

    await removePageRow({ id: roleId, section: "roles" });

    await expect(read(user.id)).resolves.toBeNull();
    await expect(read(user.id, new Date("2099-02-01T00:00:00Z"))).resolves.toBeNull();
  });

  it("stays skipped, and leaves the page as it was", async () => {
    const user = await learnerFixture();
    await saveOwnPageDetails({ line: "Machinist" });

    await expect(skipPageMission()).resolves.toStrictEqual({ status: "ready" });
    await expect(skipPageMission()).resolves.toStrictEqual({ status: "ready" });
    await expect(read(user.id)).resolves.toBeNull();

    await expect(
      db.query.profiles.findFirst({ where: { userId: user.id } }),
    ).resolves.toMatchObject({ line: "Machinist", publishedAt: null });
  });
});
