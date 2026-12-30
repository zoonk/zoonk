import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { brandSiteFixture, companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { sourceKey } from "../pages/generation";
import { claimReadyMail, claimWaitingMail, returnSetupMail } from "../pages/setup-mail";
import { academyCourseFixture } from "../problems/_test-utils/academy-course";
import { selectCompanyPages } from "../written-courses/company-pages";
import { buildAcademy } from "./build-academy";
import { findFirstLesson, findLeadCourse, getTeamFirstLesson } from "./first-lesson";
import { endAcademyWork, takeAcademyWork } from "./owe-academy";
import { takeSetupFindings } from "./take-setup-findings";

/** A company that proved its website and gathered what its academy is written from. */
async function gathered() {
  const world = await brandSiteFixture({ site: { state: "found" } });
  const organizationId = world.organization.id;
  await db.delete(tables.brandPages).where(eq(tables.brandPages.id, world.page.id));
  await signInAs(world.owner);
  return { ...world, organizationId };
}

function readSite(organizationId: string) {
  return db.query.brandSites.findFirst({ where: { organizationId } }).then(foundRow);
}

function listWrites(organizationId: string) {
  return db.query.academyWrites.findMany({
    where: { product: { organizationId } },
    with: { product: { columns: { name: true } } },
  });
}

describe(buildAcademy, () => {
  it("has the courses written once, however often it's pressed", async () => {
    const { organizationId, owner, product } = await gathered();

    const pressed = await Promise.all([1, 2].map(() => buildAcademy({ organizationId })));

    expect(pressed).toStrictEqual([{ status: "building" }, { status: "building" }]);
    await expect(readSite(organizationId)).resolves.toMatchObject({ state: "draft" });

    await expect(listWrites(organizationId)).resolves.toMatchObject([
      { language: "en", productId: product.id, status: "pending" },
    ]);

    const [words, owed] = await Promise.all([
      db.query.productWords.findMany({ where: { product: { organizationId } } }),
      db.query.followUps.findMany({ where: { kind: "writeAcademy", userId: owner.id } }),
    ]);

    expect(words).toMatchObject([
      { language: "en", line: product.description, productId: product.id },
    ]);

    expect(owed).toHaveLength(1);
  });

  it("is refused to a teammate who can't change the page, and to anyone else", async () => {
    const { organizationId } = await gathered();

    const [{ user: teammate }, stranger] = await Promise.all([
      brandMemberFixture({ organizationId, role: "member" }),
      userFixture(),
    ]);

    await signInAs(teammate);

    await expect(buildAcademy({ organizationId })).resolves.toStrictEqual({ status: "refused" });

    await signInAs(stranger);

    await expect(buildAcademy({ organizationId })).resolves.toStrictEqual({ status: "refused" });

    await expect(readSite(organizationId)).resolves.toMatchObject({ state: "found" });
    await expect(listWrites(organizationId)).resolves.toHaveLength(0);
  });

  it("has a company we found nothing to sell for teach what it does", async () => {
    const { organization, organizationId, product } = await gathered();

    await db
      .update(tables.products)
      .set({ archivedAt: new Date() })
      .where(eq(tables.products.id, product.id));

    await sourceFixture({
      extractedText: "We plant trees along the river every spring.",
      identityKey: sourceKey(organizationId),
    });

    await expect(buildAcademy({ organizationId })).resolves.toStrictEqual({ status: "building" });

    const writes = await listWrites(organizationId);

    expect(writes).toMatchObject([{ product: { name: organization.name }, status: "pending" }]);

    // Its lessons are written from what its website says, as its courses were.
    const pages = await selectCompanyPages({
      courseId: null,
      maxCharacters: 20_000,
      organizationId,
      productIds: writes.map((write) => write.productId),
      query: "planting trees",
      uses: ["product"],
    });

    expect(pages.map((page) => page.text).join("\n")).toContain("We plant trees along the river");
  });

  it("has courses about everything its websites sell, when two of them sell the same thing", async () => {
    const { organization, organizationId, product } = await gathered();
    const source = await sourceFixture();
    await buildAcademy({ organizationId });

    const connect = (host: string, names: string[]) =>
      db
        .insert(tables.brandDocuments)
        .values({
          findings: {
            products: names.map((name) => ({
              customersKnow: null,
              key: name,
              lines: { en: `${name} in one line.` },
              name,
              sourceId: source.id,
              website: `https://${host}`,
            })),
            revision: randomUUID(),
          },
          organizationId,
          origin: "site",
          state: "ready",
          title: host,
          url: `https://${host}`,
        })
        .returning()
        .then(foundRow);

    await connect(`shop.${organization.domain ?? ""}`, ["Tidewater Cards"]);
    await connect(`store.${organization.domain ?? ""}`, ["Tidewater Cards", "Tidewater Pens"]);
    await takeSetupFindings(organizationId);

    const listNames = async () => {
      const writes = await listWrites(organizationId);
      return writes.map((write) => write.product.name).toSorted();
    };

    const all = [product.name, "Tidewater Cards", "Tidewater Pens"].toSorted();

    await expect(listNames()).resolves.toStrictEqual(all);

    // Once they have courses, the team picks what else goes on its page.
    await db
      .update(tables.academyWrites)
      .set({ status: "completed" })
      .where(matching.academyWrites({ product: { organizationId } }));

    await connect(`blog.${organization.domain ?? ""}`, ["Tidewater Ink"]);
    await takeSetupFindings(organizationId);

    await expect(listNames()).resolves.toStrictEqual(all);
  });

  it("can be asked again when nothing it wrote was good enough to show", async () => {
    const { organizationId, product } = await gathered();
    await buildAcademy({ organizationId });

    const run = { organizationId, runId: randomUUID() };
    const [work] = await takeAcademyWork({ ...run, wants: "main" });
    await endAcademyWork({ ...run, language: "en", productIds: work?.productIds ?? null });

    await expect(listWrites(organizationId)).resolves.toMatchObject([{ status: "failed" }]);

    await buildAcademy({ organizationId });

    await expect(listWrites(organizationId)).resolves.toMatchObject([
      { productId: product.id, status: "pending" },
    ]);
  });

  it("tries again only what couldn't be written", async () => {
    const { organizationId, product } = await gathered();
    await buildAcademy({ organizationId });

    const second = foundRow(
      await db
        .insert(tables.products)
        .values({
          ...product,
          id: randomUUID(),
          name: "Second",
          normalizedName: randomUUID(),
          slug: randomUUID(),
        })
        .returning(),
    );

    await db
      .insert(tables.academyWrites)
      .values({ language: "en", productId: second.id, status: "completed" });

    await db
      .update(tables.academyWrites)
      .set({ status: "failed" })
      .where(eq(tables.academyWrites.productId, product.id));

    await expect(buildAcademy({ organizationId })).resolves.toStrictEqual({ status: "building" });

    const writes = await listWrites(organizationId);

    expect(new Map(writes.map(({ productId, status }) => [productId, status]))).toStrictEqual(
      new Map([
        [product.id, "pending"],
        [second.id, "completed"],
      ]),
    );
  });
});

describe(findLeadCourse, () => {
  it("gives one lesson to each company, before it's live and before anyone started a course", async () => {
    const { organizationId, product } = await gathered();
    await buildAcademy({ organizationId });
    const place = { organizationId, productId: product.id };
    const lead = await academyCourseFixture(place);

    await expect(findLeadCourse(organizationId)).resolves.toBe(lead.id);
    await expect(findFirstLesson(lead.id)).resolves.toBeNull();

    const { chapter, course, lessons } = await companyCourseFixture({ organizationId });

    await db
      .update(tables.courseChapters)
      .set({ courseId: lead.id })
      .where(matching.courseChapters({ chapterId: chapter.id, courseId: course.id }));

    const lessonId = lessons[0]?.lesson.id ?? "";

    await expect(findFirstLesson(lead.id)).resolves.toBe(lessonId);
    await expect(findLeadCourse(organizationId)).resolves.toBeNull();

    // A run that was cut before the lesson was written is asked for again.
    await db
      .update(tables.lessons)
      .set({ contentStatus: "pending" })
      .where(eq(tables.lessons.id, lessonId));

    await expect(findLeadCourse(organizationId)).resolves.toBe(lead.id);
  });

  it("gives none to a page that's live", async () => {
    const { organizationId, product } = await gathered();
    await academyCourseFixture({ organizationId, productId: product.id });

    await db
      .update(tables.brandSites)
      .set({ state: "ready" })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await expect(findLeadCourse(organizationId)).resolves.toBeNull();
  });
});

describe(getTeamFirstLesson, () => {
  it("lets a team play the one lesson written for it, and wait for it, but no other course", async () => {
    const { organizationId, product } = await gathered();
    await buildAcademy({ organizationId });
    const place = { organizationId, productId: product.id };
    const lead = await academyCourseFixture(place);
    const other = await academyCourseFixture({ ...place, title: "Quiet a loud chain" });
    const read = (courseId: string) => getTeamFirstLesson({ courseId, organizationId });

    await expect(read(lead.id)).resolves.toStrictEqual({ startedAt: null, status: "writing" });
    await expect(read(other.id)).resolves.toStrictEqual({ status: "none" });

    const { chapter, course, lessons } = await companyCourseFixture({ organizationId });
    const lessonId = lessons[0]?.lesson.id ?? "";

    await db
      .update(tables.courseChapters)
      .set({ courseId: lead.id })
      .where(matching.courseChapters({ chapterId: chapter.id, courseId: course.id }));

    // Its lessons don't have names yet.
    const naming = await db.query.chapterLessons.findMany({ where: { chapterId: chapter.id } });
    await db.delete(tables.chapterLessons).where(eq(tables.chapterLessons.chapterId, chapter.id));

    await db
      .update(tables.chapters)
      .set({ outlineStatus: "running" })
      .where(eq(tables.chapters.id, chapter.id));

    await expect(read(lead.id)).resolves.toMatchObject({ status: "writing" });

    if (naming.length > 0) {
      await db.insert(tables.chapterLessons).values(naming);
    }

    await db
      .update(tables.lessons)
      .set({ contentStatus: "running" })
      .where(eq(tables.lessons.id, lessonId));

    await expect(read(lead.id)).resolves.toMatchObject({ status: "writing" });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.id, lessonId));

    await expect(read(lead.id)).resolves.toStrictEqual({ lessonId, status: "ready" });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "failed" })
      .where(eq(tables.lessons.id, lessonId));

    await expect(read(lead.id)).resolves.toStrictEqual({ status: "none" });

    await signInAs(await userFixture());

    await expect(read(lead.id)).resolves.toMatchObject({ status: "notFound" });
  });
});

describe("the emails that bring a company back", () => {
  it("tells its owners once that the courses are written, and again only when nobody got it", async () => {
    const { organizationId, owner, product } = await gathered();
    await buildAcademy({ organizationId });

    await expect(claimReadyMail(organizationId)).resolves.toStrictEqual([]);

    await academyCourseFixture({ organizationId, productId: product.id });

    const claims = await Promise.all([1, 2].map(() => claimReadyMail(organizationId)));
    const [mail, ...others] = claims.flat();

    expect(mail).toMatchObject({ kind: "ready", locale: "en", owners: [owner.email] });
    expect(others).toHaveLength(0);

    await returnSetupMail({ kind: "ready", organizationId });

    // The daily sweep looks at every company, so one whose mail bounced hears a day later.
    const swept = await claimReadyMail();

    expect(swept.filter((owed) => owed.organizationId === organizationId)).toHaveLength(1);
  });

  it("reminds them once, a day after they stopped, and never once it's live", async () => {
    const [left, live] = await Promise.all([gathered(), gathered()]);
    const now = new Date();
    const tomorrow = new Date(now.getTime() + MS_PER_DAY + 1000);

    const ours = new Set([left.organizationId, live.organizationId]);

    const remind = async (at: Date) => {
      const mails = await claimWaitingMail(at);

      return mails.flatMap(({ organizationId }) =>
        ours.has(organizationId) ? organizationId : [],
      );
    };

    await db
      .update(tables.brandSites)
      .set({ state: "ready" })
      .where(eq(tables.brandSites.organizationId, live.organizationId));

    await expect(remind(now)).resolves.toStrictEqual([]);
    await expect(remind(tomorrow)).resolves.toStrictEqual([left.organizationId]);
    await expect(remind(tomorrow)).resolves.toStrictEqual([]);
  });
});
