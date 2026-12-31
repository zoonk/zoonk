import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { checkPagePicture } from "@zoonk/ai/tasks/people/check-page-picture";
import { db, eq, matching, tables } from "@zoonk/db";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";
import sharp from "sharp";
import { Response, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { storedAt } from "../../_test-utils/blob-uploads";
import { listOwed } from "../../_test-utils/follow-ups";
import { mockSession } from "../../_test-utils/mock-session";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { getOwnPage } from "../profile/get-own-page";
import { saveOwnPageDetails } from "../profile/save-details";
import { getPublicPerson } from "../public/get-public-person";
import { publishOwnPage } from "../publish/publish-page";
import { restorePersonPage, takeDownPersonPage } from "../safety/staff-reports";
import { keepGooglePhoto } from "./keep-google-photo";

// Google's own server is the one thing these can't have.
vi.mock("undici", async (original) => ({ ...(await original<object>()), fetch: vi.fn() }));

const GOOGLE = "https://lh3.googleusercontent.com/a/ana=s96-c";
const ADULT = { birthYear: 1990, language: "en" } as const;
const ANSWER = { latencyMs: 0, model: "", requestedModel: "", state: "", systemPrompt: "" };

const PASSED = {
  ...ANSWER,
  probability: 0,
  refused: false,
  usage: { inputTokens: 0, outputTokens: 0 },
};

async function googlePerson({ image = GOOGLE, isPublic }: { image?: string; isPublic: boolean }) {
  const person = await personFixture({
    profile: isPublic ? { showsPhoto: false } : { publishedAt: null },
  });

  await db.update(tables.users).set({ image }).where(eq(tables.users.id, person.id));
  mockSession(person.id);
  return person;
}

/** What the workflow does with what was owed. */
async function deliver(userId: string) {
  const owed = await listOwed(userId);

  if (owed.some(({ kind }) => kind === "keepGooglePhoto")) {
    await keepGooglePhoto({ askId: randomUUID(), userId });
  }
}

function countChecks(userId: string) {
  return db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId }));
}

async function readPhoto(username: string) {
  const person = await getPublicPerson(username);
  return person?.photoUrl;
}

describe("the photo someone's Google account came with", () => {
  beforeEach(async () => {
    const picture = await sharp({
      create: { background: "#aa7755", channels: 3, height: 640, width: 640 },
    })
      .png()
      .toBuffer();

    vi.mocked(checkPagePicture).mockReset().mockResolvedValue(PASSED);

    vi.mocked(fetch)
      .mockReset()
      .mockImplementation(
        async () =>
          new Response(new Uint8Array(picture), { headers: { "content-type": "image/png" } }),
      );

    vi.mocked(put).mockImplementation(async (pathname) =>
      storedAt({ pathname, url: `https://${PUBLIC_IMAGE_HOSTS[0]}/${pathname}` }),
    );
  });

  it("is on the page they publish, and others see it only once it's checked and ours", async () => {
    const person = await googlePerson({ isPublic: false });

    await expect(getOwnPage()).resolves.toMatchObject({ page: { photoState: "shown" } });
    await expect(publishOwnPage(ADULT)).resolves.toMatchObject({ status: "saved" });
    await expect(readPhoto(person.username)).resolves.toBeNull();

    const checks = await countChecks(person.id);
    await deliver(person.id);

    await expect(readPhoto(person.username)).resolves.toContain(getPagePictureFolder(person.id));
    await expect(countChecks(person.id)).resolves.toBe(checks + 1);
  });

  it("never lands on a page staff took down, or on it once it's back", async () => {
    const person = await googlePerson({ isPublic: false });
    await publishOwnPage(ADULT);
    const { key } = await signInStaffWithPasskey();

    await withApproval(key, (approval) =>
      takeDownPersonPage({ approval, personId: person.id, reason: "impersonation" }),
    );

    await deliver(person.id);
    await withApproval(key, (approval) => restorePersonPage({ approval, personId: person.id }));

    await expect(readPhoto(person.username)).resolves.toBeNull();
    expect(checkPagePicture).not.toHaveBeenCalled();
  });

  it("stays off when it can't be public, and says so to its owner", async () => {
    const person = await googlePerson({ isPublic: false });
    await publishOwnPage(ADULT);
    vi.mocked(checkPagePicture).mockResolvedValue({ ...PASSED, refused: true });
    await deliver(person.id);

    await expect(readPhoto(person.username)).resolves.toBeNull();
    await expect(getOwnPage()).resolves.toMatchObject({ page: { photoState: "hidden" } });
  });

  it("waits for its owner's switch on a public page, whose last choice stands", async () => {
    const person = await googlePerson({ isPublic: true });
    await deliver(person.id);

    expect(fetch).not.toHaveBeenCalled();

    await saveOwnPageDetails({ showsPhoto: true });

    vi.mocked(checkPagePicture).mockImplementationOnce(async () => {
      await saveOwnPageDetails({ showsPhoto: false });
      return PASSED;
    });

    await deliver(person.id);

    await expect(readPhoto(person.username)).resolves.toBeNull();

    await saveOwnPageDetails({ showsPhoto: true });
    await deliver(person.id);

    await expect(readPhoto(person.username)).resolves.toContain(getPagePictureFolder(person.id));
  });

  it("never replaces a photo they chose while it was being checked", async () => {
    const person = await googlePerson({ isPublic: false });
    const chosen = `https://${PUBLIC_IMAGE_HOSTS[0]}/${getPagePictureFolder(person.id)}mine.webp`;
    await publishOwnPage(ADULT);

    vi.mocked(checkPagePicture).mockImplementationOnce(async () => {
      await db.update(tables.users).set({ image: chosen }).where(eq(tables.users.id, person.id));
      return PASSED;
    });

    await deliver(person.id);

    await expect(readPhoto(person.username)).resolves.toBe(chosen);
  });

  it("is never fetched from an address that isn't Google's", async () => {
    const image = "https://lh3.googleusercontent.com.example/a/ana";
    const person = await googlePerson({ image, isPublic: false });

    await expect(getOwnPage()).resolves.toMatchObject({ page: { photoState: "needsUpload" } });

    await publishOwnPage(ADULT);
    await keepGooglePhoto({ askId: randomUUID(), userId: person.id });

    await expect(readPhoto(person.username)).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
