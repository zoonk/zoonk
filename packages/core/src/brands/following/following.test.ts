import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import {
  brandFixture,
  followFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { daysAgo } from "../../_test-utils/days-ago";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { pageLesson } from "../../_test-utils/page-lesson";
import { whatsNewKey } from "../../library/products/whats-new-key";
import { getLearnerSession } from "../../users/get-session";
import { stopSharingWithCompany } from "./company-sharing";
import { type FollowTarget, follow, getFollow, markNewsSeen, unfollow } from "./follow";
import { getTodayBrandNews, listFollowedBrands } from "./list-followed-brands";

const language = "en";

const brandOf = (id: string): FollowTarget => ({ id, kind: "brand" });
const productOf = (id: string): FollowTarget => ({ id, kind: "product" });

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

  await subscriptionFixture({ plan: "brand", referenceId: organization.id });

  return organization;
}

/** A brand Zoonk wrote one course about, `days` ago. */
async function zoonkBrand({ days = 30 }: { days?: number } = {}) {
  const brand = await brandFixture({ name: `Alder Paper ${randomUUID()}` });

  const product = await productFixture({ name: "Alder Pads", organizationId: brand.id });

  const course = await courseFixture({
    createdAt: daysAgo(days),
    isPublished: true,
    language,
    organizationId: brand.id,
    productId: product.id,
  });

  return { brand, course, product };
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
  await followFixture({ followedAt: daysAgo(days), organizationId: brandId, userId });
}

async function readFollowed(brandId: string) {
  const result = await listFollowedBrands({ language });
  return result.status === "ready" ? result.following.find(({ id }) => id === brandId) : null;
}

async function readProducts() {
  const result = await listFollowedBrands({ language });
  return result.status === "ready" ? result.products : [];
}

describe(follow, () => {
  it("shares a name and an email only once the person agrees, and never their progress", async () => {
    const [user, company] = await Promise.all([signIn(), subscribedCompany()]);
    const tie = { brandId: company.id, userId: user.id };

    await expect(getFollow(brandOf(company.id))).resolves.toStrictEqual({
      following: false,
      needsAgreement: true,
      status: "ready",
    });

    await expect(follow({ target: brandOf(company.id) })).resolves.toStrictEqual({
      status: "agreementNeeded",
    });

    await expect(readPerson(tie)).resolves.toBeUndefined();

    await expect(follow({ agreed: true, target: brandOf(company.id) })).resolves.toStrictEqual({
      status: "ready",
    });

    await expect(readPerson(tie)).resolves.toMatchObject({
      consentedAt: null,
      followAgreedAt: expect.any(Date),
    });

    await expect(getFollow(brandOf(company.id))).resolves.toStrictEqual({
      following: true,
      needsAgreement: false,
      status: "ready",
    });

    await unfollow(brandOf(company.id));

    await expect(readPerson(tie)).resolves.toMatchObject({ followAgreedAt: null });
  });

  it("asks nothing for a brand Zoonk wrote about, for a guest, or after the company's own notice", async () => {
    const [{ brand }, company] = await Promise.all([zoonkBrand(), subscribedCompany()]);

    const user = await signIn();

    await expect(follow({ target: brandOf(brand.id) })).resolves.toStrictEqual({ status: "ready" });

    await db
      .insert(tables.brandPeople)
      .values({ consentedAt: new Date(), organizationId: company.id, userId: user.id });

    await expect(follow({ target: brandOf(company.id) })).resolves.toStrictEqual({
      status: "ready",
    });

    const guest = await signIn({ isGuest: true });

    await expect(follow({ agreed: true, target: brandOf(company.id) })).resolves.toStrictEqual({
      status: "ready",
    });

    await expect(readPerson({ brandId: company.id, userId: guest.id })).resolves.toBeUndefined();

    await expect(getFollow(brandOf(company.id))).resolves.toMatchObject({ following: true });
  });

  it("takes one yes for a company and its products, and ends it with the last of them", async () => {
    const [user, company] = await Promise.all([signIn(), subscribedCompany()]);
    const product = await productFixture({ organizationId: company.id });
    const tie = { brandId: company.id, userId: user.id };
    const targets = [brandOf(company.id), productOf(product.id)];

    await expect(follow({ target: productOf(product.id) })).resolves.toStrictEqual({
      status: "agreementNeeded",
    });

    await follow({ agreed: true, target: productOf(product.id) });
    await follow({ target: brandOf(company.id) });

    await expect(Promise.all(targets.map((target) => getFollow(target)))).resolves.toStrictEqual([
      { following: true, needsAgreement: false, status: "ready" },
      { following: true, needsAgreement: false, status: "ready" },
    ]);

    await unfollow(brandOf(company.id));

    await expect(readPerson(tie)).resolves.toMatchObject({ followAgreedAt: expect.any(Date) });

    await unfollow(productOf(product.id));

    await expect(readPerson(tie)).resolves.toMatchObject({ followAgreedAt: null });

    await follow({ agreed: true, target: productOf(product.id) });
    await stopSharingWithCompany({ brandId: company.id });

    await expect(getFollow(productOf(product.id))).resolves.toStrictEqual({
      following: false,
      needsAgreement: true,
      status: "ready",
    });
  });

  it("finds no product its company took out", async () => {
    const [{ product }] = await Promise.all([brandSiteFixture(), signIn()]);

    await db
      .update(tables.products)
      .set({ archivedAt: new Date() })
      .where(eq(tables.products.id, product.id));

    await expect(follow({ target: productOf(product.id) })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("finds no private page, and no other company on a company's own site", async () => {
    const [preview, { brand }, company] = await Promise.all([
      brandSiteFixture({ site: { claimedAt: null } }),
      zoonkBrand(),
      subscribedCompany(),
    ]);

    const user = await signIn();

    await expect(follow({ target: brandOf(preview.organization.id) })).resolves.toStrictEqual({
      status: "notFound",
    });

    vi.mocked(getLearnerSession).mockResolvedValueOnce({
      session: { createdAt: new Date(), expiresAt: new Date(), id: randomUUID() },
      site: { custom: false, hostname: "harbor.zoonk.app", organizationId: company.id },
      user: { email: user.email, id: user.id, isAnonymous: false, name: user.name },
    });

    await expect(follow({ target: brandOf(brand.id) })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});

describe(listFollowedBrands, () => {
  it("keeps what someone follows for as long as its page is up", async () => {
    const [, { organization, product }] = await Promise.all([signIn(), brandSiteFixture()]);
    await follow({ target: brandOf(organization.id) });
    await follow({ target: productOf(product.id) });

    const readAll = async () => {
      const result = await listFollowedBrands({ language });

      return result.status === "ready"
        ? {
            brands: result.following.map(({ id }) => id),
            isOffered: result.more.some(({ id }) => id === organization.id),
            products: result.products.map(({ brand, id }) => [brand.id, id]),
          }
        : null;
    };

    await expect(readFollowed(organization.id)).resolves.toMatchObject({
      isClaimed: true,
      isVerified: false,
      productNames: [product.name],
    });

    await expect(readAll()).resolves.toStrictEqual({
      brands: [organization.id],
      isOffered: false,
      products: [[organization.id, product.id]],
    });

    await unfollow(brandOf(organization.id));

    await expect(readAll()).resolves.toMatchObject({ brands: [], isOffered: true });

    await db
      .update(tables.brandSites)
      .set({ removedAt: new Date() })
      .where(eq(tables.brandSites.organizationId, organization.id));

    await expect(readAll()).resolves.toStrictEqual({ brands: [], isOffered: false, products: [] });
  });

  it("tells news of a product apart from its brand's", async () => {
    const [user, { brand, product }] = await Promise.all([signIn(), zoonkBrand()]);
    const other = await productFixture({ name: "Alder Pens", organizationId: brand.id });

    await Promise.all([
      followFixture({ followedAt: daysAgo(5), productId: product.id, userId: user.id }),
      productReleaseFixture({ name: "Pads 2", productId: product.id, releasedAt: daysAgo(3) }),
      productReleaseFixture({ name: "Pens 9", productId: other.id, releasedAt: daysAgo(1) }),
    ]);

    await expect(readProducts()).resolves.toMatchObject([
      {
        brand: { id: brand.id },
        id: product.id,
        isNew: true,
        news: { title: "Alder Pads Pads 2" },
      },
    ]);

    await markNewsSeen(productOf(product.id));

    await expect(readProducts()).resolves.toMatchObject([{ isNew: false }]);
  });

  it("marks what came out after the follow as new until it's opened", async () => {
    const [user, { brand, course }] = await Promise.all([signIn(), zoonkBrand({ days: 2 })]);
    await followedSince({ brandId: brand.id, days: 5, userId: user.id });

    await expect(readFollowed(brand.id)).resolves.toMatchObject({
      isNew: true,
      news: { courseId: course.id, title: course.title },
    });

    await markNewsSeen(brandOf(brand.id));

    await expect(readFollowed(brand.id)).resolves.toMatchObject({ isNew: false });
  });

  it("tells of a company's new lesson by its own address, once it's on the page", async () => {
    const [user, { organization, product }] = await Promise.all([signIn(), brandSiteFixture()]);
    const brandId = organization.id;

    const [{ course }] = await Promise.all([
      pageLesson({ organizationId: brandId, title: "Send your first invoice" }),
      followedSince({ brandId, days: 5, userId: user.id }),
      followFixture({ followedAt: daysAgo(5), productId: product.id, userId: user.id }),
    ]);

    const news = {
      courseId: null,
      courseSlug: null,
      lessonSlug: course.slug,
      title: "Send your first invoice",
    };

    await expect(readFollowed(brandId)).resolves.toMatchObject({ isNew: true, news });
    await expect(readProducts()).resolves.toMatchObject([{ isNew: true, news }]);

    await db
      .update(tables.academyCourses)
      .set({ hiddenAt: new Date() })
      .where(eq(tables.academyCourses.courseId, course.id));

    await expect(readFollowed(brandId)).resolves.toMatchObject({ news: null });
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

    await markNewsSeen(brandOf(recent.brand.id));

    await expect(getTodayBrandNews({ language })).resolves.toBeNull();
  });
});
