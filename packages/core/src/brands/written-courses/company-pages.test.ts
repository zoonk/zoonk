import { pickCompanyPages } from "@zoonk/ai/tasks/brands/pick-company-pages";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { type BrandDocumentAudience, type BrandDocumentTopic } from "@zoonk/db/enums";
import { brandSiteFixture, companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { findCourseReading, selectCompanyPages } from "./company-pages";
import { countUnreadDocuments, pickPages } from "./pick-pages";
import { getWrittenChapterKey } from "./written-chapter";
import { ensureWrittenCourse } from "./written-course";

const PRODUCT = "Tighten the rack with a 5 mm key.";
const CULTURE = "Everyone rides the first hour of the week.";
const TEAM = "Loaner bikes over 900 euros need two initials.";

async function document({
  audience = "public",
  isFile = false,
  organizationId,
  text,
  topic = "product",
}: {
  audience?: BrandDocumentAudience;
  isFile?: boolean;
  organizationId: string;
  text: string;
  topic?: BrandDocumentTopic;
}) {
  const isTeam = audience === "team";

  const source = await sourceFixture({
    extractedText: text,
    kind: isFile ? "upload" : "official",
    organizationId,
    title: text,
    url: `https://halden.example/caf%E9/${crypto.randomUUID()}`,
    visibility: isTeam ? "private" : "public",
  });

  const { id: documentId } = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({ audience, organizationId, origin: "upload", title: text, topic })
      .returning(),
  );

  await db.insert(tables.brandDocumentSources).values({ documentId, sourceId: source.id });
}

async function readFor(courseId: string): Promise<string[]> {
  const reading = await findCourseReading(courseId);

  const pages = reading
    ? await selectCompanyPages({ ...reading, maxCharacters: 10_000, query: "rack" })
    : [];

  return pages.map((page) => page.text).toSorted();
}

describe(findCourseReading, () => {
  it("lets each course read the documents meant for whoever studies it, and none a team's", async () => {
    const { answer, organization } = await brandSiteFixture();
    const organizationId = organization.id;

    const [culture, opening] = await Promise.all([
      companyCourseFixture({ organizationId, title: "How we work" }),
      companyCourseFixture({ organizationId, title: "Mechanic" }),
      document({ organizationId, text: PRODUCT }),
      document({ organizationId, text: CULTURE, topic: "culture" }),
      document({ audience: "team", organizationId, text: TEAM }),
    ]);

    await Promise.all(
      [
        { course: culture.course, kind: "culture" as const },
        { course: opening.course, kind: "opening" as const },
      ].map(({ course, kind }) =>
        libraryChapterFixture({
          homeCourseId: course.id,
          identityKey: getWrittenChapterKey({ id: course.id, kind }),
          organizationId,
        }),
      ),
    );

    await expect(readFor(answer.course.id)).resolves.toStrictEqual([PRODUCT]);
    await expect(readFor(culture.course.id)).resolves.toStrictEqual([CULTURE]);
    await expect(readFor(opening.course.id)).resolves.toStrictEqual([CULTURE, PRODUCT]);
  });
});

describe(pickPages, () => {
  it("reads what was picked for a course, from the pages its learners may read", async () => {
    const { organization } = await brandSiteFixture();
    const organizationId = organization.id;

    const opening = foundRow(
      await db
        .insert(tables.brandOpenings)
        .values({
          applyUrl: "https://halden.example/apply",
          organizationId,
          slug: "mechanic",
          title: "Mechanic",
        })
        .returning(),
    );

    const target = { id: opening.id, kind: "opening", language: "en" } as const;
    const course = foundRow(await ensureWrittenCourse(target));
    const topics = Array.from({ length: 14 }, (_, index) => `Page ${String(index + 1)}`);

    await document({ audience: "team", organizationId, text: TEAM });

    for (const text of topics) {
      // oxlint-disable-next-line no-await-in-loop -- Pages are offered in the order they were read.
      await document({ organizationId, text });
    }

    vi.mocked(pickCompanyPages).mockResolvedValue({
      data: { pages: [13, 2] },
    } as unknown as Awaited<ReturnType<typeof pickCompanyPages>>);

    const input = { analytics: { holdId: "hold" }, course, target, workflowRunId: "run" };

    await pickPages(input);
    await pickPages(input);

    expect(pickCompanyPages).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        analytics: expect.objectContaining({ contentScope: "shared", holdId: "hold" }),
      }),
    );

    const offered = vi.mocked(pickCompanyPages).mock.lastCall?.[0].pages ?? [];
    const [, second = "", thirteenth = ""] = [null, offered[1]?.title, offered[12]?.title];

    expect(offered).toHaveLength(topics.length);
    expect(JSON.stringify(offered)).not.toContain(TEAM);
    await expect(readFor(course.courseId)).resolves.toHaveLength(2);

    await db
      .update(tables.brandDocuments)
      .set({ archivedAt: new Date() })
      .where(matching.brandDocuments({ organizationId, sources: { source: { title: second } } }));

    const left = foundRow(
      await db.query.sources.findFirst({ where: { organizationId, title: thirteenth } }),
    );

    await expect(readFor(course.courseId)).resolves.toStrictEqual([left.extractedText]);
  });

  it("reads a team's files whatever they're called, and no web page nothing picked", async () => {
    const { organization } = await brandSiteFixture();
    const organizationId = organization.id;
    const { course } = await companyCourseFixture({ organizationId, visibility: "private" });

    await Promise.all([
      document({ audience: "team", isFile: true, organizationId, text: TEAM }),
      ...Array.from({ length: 14 }, (_, index) =>
        document({ organizationId, text: `Rack page ${String(index)}` }),
      ),
    ]);

    await expect(readFor(course.id)).resolves.toStrictEqual([TEAM]);
  });
});

describe(countUnreadDocuments, () => {
  it("counts what was just added for the course's readers, and nothing a reading left behind", async () => {
    const { answer, organization } = await brandSiteFixture();
    const added = { organizationId: organization.id, origin: "site" as const };

    await db.insert(tables.brandDocuments).values([
      { ...added, title: "Just added" },
      { ...added, state: "reading", title: "Being read" },
      { ...added, audience: "team", title: "The team's" },
      { ...added, readAt: new Date(), state: "reading", title: "Read again" },
      { ...added, state: "failed", title: "Blocked" },
      { ...added, createdAt: new Date(Date.now() - MS_PER_HOUR), title: "Stopped" },
    ]);

    await expect(countUnreadDocuments(answer.course.id)).resolves.toBe(2);
  });
});
