import { put } from "@vercel/blob";
import { checkPagePicture } from "@zoonk/ai/tasks/people/check-page-picture";
import { db, eq, tables } from "@zoonk/db";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";
import sharp from "sharp";
import { Response, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { storedAt } from "../../_test-utils/blob-uploads";
import { mockSession } from "../../_test-utils/mock-session";
import { refuseNextPicture } from "../../_test-utils/refuse-next-picture";
import { getOwnPage } from "../profile/get-own-page";
import { saveOwnPageDetails } from "../profile/save-details";
import { getPublicPerson } from "../public/get-public-person";
import { publishOwnPage } from "../publish/publish-page";

// Google's own server is the one thing these can't have.
vi.mock("undici", async (original) => ({ ...(await original<object>()), fetch: vi.fn() }));

const GOOGLE = "https://lh3.googleusercontent.com/a/ana=s96-c";
const ADULT = { birthYear: 1990, language: "en" } as const;

async function googlePerson({ image = GOOGLE, isPublic }: { image?: string; isPublic: boolean }) {
  const person = await personFixture({
    profile: isPublic ? { showsPhoto: false } : { publishedAt: null },
  });

  await db.update(tables.users).set({ image }).where(eq(tables.users.id, person.id));
  mockSession(person.id);
  return person;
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

    vi.mocked(checkPagePicture).mockClear();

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

  it("is on the page they publish, checked and kept as an upload is", async () => {
    const person = await googlePerson({ isPublic: false });

    await expect(getOwnPage()).resolves.toMatchObject({ page: { photoState: "shown" } });
    await expect(publishOwnPage(ADULT)).resolves.toMatchObject({ status: "saved" });

    await expect(readPhoto(person.username)).resolves.toContain(getPagePictureFolder(person.id));
    expect(checkPagePicture).toHaveBeenCalledOnce();
  });

  it("stays off a page published with its switch off, or when it can't be public", async () => {
    const hidden = await googlePerson({ isPublic: false });
    await saveOwnPageDetails({ showsPhoto: false });
    await publishOwnPage(ADULT);

    await expect(readPhoto(hidden.username)).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();

    const refused = await googlePerson({ isPublic: false });
    refuseNextPicture();

    await expect(publishOwnPage(ADULT)).resolves.toMatchObject({
      change: { page: { photoState: "hidden" } },
      status: "saved",
    });

    await expect(readPhoto(refused.username)).resolves.toBeNull();
  });

  it("stays off when its owner turns it off while the page is being published", async () => {
    const person = await googlePerson({ isPublic: false });

    const answer = await checkPagePicture({
      image: { data: new Uint8Array(), mediaType: "image/png" },
    });

    vi.mocked(checkPagePicture).mockImplementationOnce(async () => {
      await saveOwnPageDetails({ showsPhoto: false });
      return answer;
    });

    await expect(publishOwnPage(ADULT)).resolves.toMatchObject({ status: "saved" });
    await expect(readPhoto(person.username)).resolves.toBeNull();
  });

  it("waits for its owner's switch on a page that's public already", async () => {
    const person = await googlePerson({ isPublic: true });

    await expect(readPhoto(person.username)).resolves.toBeNull();

    refuseNextPicture();

    await expect(saveOwnPageDetails({ showsPhoto: true })).resolves.toStrictEqual({
      status: "pictureRefused",
    });

    await expect(saveOwnPageDetails({ showsPhoto: true })).resolves.toMatchObject({
      change: { page: { photoState: "shown" } },
    });

    await expect(readPhoto(person.username)).resolves.toContain(getPagePictureFolder(person.id));
  });

  it("is never fetched from an address that isn't Google's", async () => {
    const image = "https://lh3.googleusercontent.com.example/a/ana";
    const person = await googlePerson({ image, isPublic: false });

    await expect(getOwnPage()).resolves.toMatchObject({ page: { photoState: "needsUpload" } });

    await publishOwnPage(ADULT);

    await expect(readPhoto(person.username)).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
