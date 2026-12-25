import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import {
  brandFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { whatsNewKey } from "../../library/products/whats-new-key";
import { getLearnerSession } from "../../users/get-session";
import { followBrand, getBrandFollow, markBrandNewsSeen, unfollowBrand } from "./follow-brand";
import { getTodayBrandNews, listFollowedBrands } from "./list-followed-brands";

const language = "en";

function daysAgo(days: number) {
  return new Date(Date.now() - days * MS_PER_DAY);
}

async function signIn({ isGuest = false } = {}) {
  const user = await userFixture();

  if (isGuest) {
    mockGuestSession(user.id);
  } else {
    mockSession(user.id);
  }

  return user;
}

async function subscribedCompany() {
  const { organization } = await brandSiteFixture({ name: `Harbor Kayaks ${randomUUID()}` });

  await db
    .insert(tables.subscriptions)
    .values({ plan: "brand", provider: "stripe", referenceId: organization.id, status: "active" });

  return organization;
}

/** A brand Zoonk wrote one course about, `days` ago. */
async function zoonkBrand({ days = 30 }: { days?: number } = {}) {
  const brand = await brandFixture({ name: `Alder Paper ${randomUUID()}` });

  const course = await courseFixture({
    createdAt: daysAgo(days),
    isPublished: true,
    language,
    organizationId: brand.id,
  });

  return { brand, course };
}

function readPerson({ brandId, userId }: { brandId: string; userId: string }) {
  return db.query.brandPeople.findFirst({ where: { organizationId: brandId, userId } });
}

async function followedSince({
  brandId,
  days,
  userId,
}: {
  brandId: string;
  days: number;
  userId: string;
}) {
  await db
    .insert(tables.brandPeople)
    .values({ followedAt: daysAgo(days), organizationId: brandId, userId });
}

async function readFollowed(brandId: string) {
  const result = await listFollowedBrands({ language });
  return result.status === "ready" ? result.following.find(({ id }) => id === brandId) : null;
}

describe(followBrand, () => {
  it("shares a name and an email only once the person agrees, and never their progress", async () => {
    const [user, company] = await Promise.all([signIn(), subscribedCompany()]);
    const tie = { brandId: company.id, userId: user.id };

    await expect(getBrandFollow({ brandId: company.id })).resolves.toStrictEqual({
      following: false,
      needsAgreement: true,
      status: "ready",
    });

    await expect(followBrand({ brandId: company.id })).resolves.toStrictEqual({
      status: "agreementNeeded",
    });

    await expect(readPerson(tie)).resolves.toBeUndefined();

    await expect(followBrand({ agreed: true, brandId: company.id })).resolves.toStrictEqual({
      status: "ready",
    });

    await expect(readPerson(tie)).resolves.toMatchObject({
      consentedAt: null,
      followAgreedAt: expect.any(Date),
      followedAt: expect.any(Date),
    });

    await expect(getBrandFollow({ brandId: company.id })).resolves.toStrictEqual({
      following: true,
      needsAgreement: false,
      status: "ready",
    });

    await unfollowBrand({ brandId: company.id });

    await expect(readPerson(tie)).resolves.toMatchObject({
      followAgreedAt: null,
      followedAt: null,
    });
  });

  it("asks nothing for a brand Zoonk wrote about, for a guest, or after the company's own notice", async () => {
    const [{ brand }, company] = await Promise.all([zoonkBrand(), subscribedCompany()]);

    const user = await signIn();

    await expect(followBrand({ brandId: brand.id })).resolves.toStrictEqual({ status: "ready" });

    await db
      .insert(tables.brandPeople)
      .values({ consentedAt: new Date(), organizationId: company.id, userId: user.id });

    await expect(followBrand({ brandId: company.id })).resolves.toStrictEqual({ status: "ready" });

    const guest = await signIn({ isGuest: true });

    await expect(followBrand({ agreed: true, brandId: company.id })).resolves.toStrictEqual({
      status: "ready",
    });

    await expect(readPerson({ brandId: company.id, userId: guest.id })).resolves.toMatchObject({
      followAgreedAt: null,
      followedAt: expect.any(Date),
    });
  });

  it("finds no private page, and no other company on a company's own site", async () => {
    const [preview, { brand }, company] = await Promise.all([
      brandSiteFixture({ site: { claimedAt: null } }),
      zoonkBrand(),
      subscribedCompany(),
    ]);

    const user = await signIn();

    await expect(followBrand({ brandId: preview.organization.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    vi.mocked(getLearnerSession).mockResolvedValueOnce({
      session: { createdAt: new Date(), expiresAt: new Date(), id: randomUUID() },
      site: { custom: false, hostname: "harbor.zoonk.app", organizationId: company.id },
      user: { email: user.email, id: user.id, isAnonymous: false, name: user.name },
    });

    await expect(followBrand({ brandId: brand.id })).resolves.toStrictEqual({ status: "notFound" });
  });
});

describe(listFollowedBrands, () => {
  it("keeps a followed company whether or not it subscribes, and offers it to others only then", async () => {
    const [user, { organization }] = await Promise.all([signIn(), brandSiteFixture()]);
    const product = await productFixture({ organizationId: organization.id });
    await followBrand({ brandId: organization.id });

    const isOffered = async () => {
      const result = await listFollowedBrands({ language });
      return result.status === "ready" && result.more.some(({ id }) => id === organization.id);
    };

    await expect(readFollowed(organization.id)).resolves.toMatchObject({
      kind: "company",
      productNames: expect.arrayContaining([product.name]),
    });

    const subscription = foundRow(
      await db
        .insert(tables.subscriptions)
        .values({
          plan: "brand",
          provider: "stripe",
          referenceId: organization.id,
          status: "active",
        })
        .returning(),
    );

    await expect(readFollowed(organization.id)).resolves.toMatchObject({ id: organization.id });

    await db
      .update(tables.subscriptions)
      .set({ endedAt: new Date(), status: "canceled" })
      .where(eq(tables.subscriptions.id, subscription.id));

    await expect(readFollowed(organization.id)).resolves.toMatchObject({ id: organization.id });

    await unfollowBrand({ brandId: organization.id });

    await expect(isOffered()).resolves.toBe(false);

    await db
      .update(tables.brandPeople)
      .set({ followedAt: new Date() })
      .where(matching.brandPeople({ organizationId: organization.id, userId: user.id }));

    await db
      .update(tables.brandSites)
      .set({ removedAt: new Date() })
      .where(eq(tables.brandSites.organizationId, organization.id));

    await expect(readFollowed(organization.id)).resolves.toBeUndefined();
  });

  it("marks what came out after the follow as new until it's opened", async () => {
    const [user, { brand, course }] = await Promise.all([signIn(), zoonkBrand({ days: 2 })]);
    await followedSince({ brandId: brand.id, days: 5, userId: user.id });

    await expect(readFollowed(brand.id)).resolves.toMatchObject({
      isNew: true,
      news: { courseId: course.id, title: course.title },
    });

    await markBrandNewsSeen({ brandId: brand.id });

    await expect(readFollowed(brand.id)).resolves.toMatchObject({ isNew: false });
  });

  it("shows a release already out over an older course, and never an announced one", async () => {
    const [user, { brand }] = await Promise.all([signIn(), zoonkBrand()]);
    const product = await productFixture({ name: "Alder", organizationId: brand.id });

    await Promise.all([
      followedSince({ brandId: brand.id, days: 5, userId: user.id }),
      productReleaseFixture({ name: "Alder 4", productId: product.id, releasedAt: daysAgo(3) }),
      productReleaseFixture({ name: "Alder 5", productId: product.id, releasedAt: daysAgo(-9) }),
    ]);

    await expect(readFollowed(brand.id)).resolves.toMatchObject({
      isNew: true,
      news: { courseId: null, title: "Alder 4" },
    });
  });

  it("names a release by what a course teaches about it once its lesson is there", async () => {
    const [user, { brand, course }] = await Promise.all([signIn(), zoonkBrand()]);
    const product = await productFixture({ name: "Trail rack", organizationId: brand.id });

    const [release, lesson] = await Promise.all([
      productReleaseFixture({ name: "2.1", productId: product.id, releasedAt: daysAgo(3) }),
      libraryLessonFixture({ language }),
      followedSince({ brandId: brand.id, days: 5, userId: user.id }),
    ]);

    await expect(readFollowed(brand.id)).resolves.toMatchObject({
      news: { title: "Trail rack 2.1" },
    });

    const chapter = await libraryChapterFixture({
      homeCourseId: course.id,
      identityKey: whatsNewKey({ audience: null, releaseId: release.id }),
      language,
      outlineStatus: "completed",
      title: "Fit the new rack",
    });

    await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 });

    await expect(readFollowed(brand.id)).resolves.toMatchObject({
      news: { courseId: course.id, courseSlug: course.slug, title: "Fit the new rack" },
    });
  });
});

describe(getTodayBrandNews, () => {
  it("shows one new thing for a week, then nothing", async () => {
    const [user, recent, older] = await Promise.all([
      signIn(),
      zoonkBrand({ days: 2 }),
      zoonkBrand({ days: 8 }),
    ]);

    await Promise.all(
      [recent, older].map(({ brand }) =>
        followedSince({ brandId: brand.id, days: 20, userId: user.id }),
      ),
    );

    await expect(getTodayBrandNews({ language })).resolves.toMatchObject({ id: recent.brand.id });

    await markBrandNewsSeen({ brandId: recent.brand.id });

    await expect(getTodayBrandNews({ language })).resolves.toBeNull();
  });
});
