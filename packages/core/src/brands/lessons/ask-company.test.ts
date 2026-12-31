import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { pageLesson } from "../../_test-utils/page-lesson";
import { listBrandProblems } from "../problems/list-brand-problems";
import { askCompany } from "./ask-company";

const listAsks = (organizationId: string) =>
  db.query.brandProblems.findMany({
    orderBy: { title: "asc" },
    where: { fromVisitor: true, organizationId },
  });

function ask(brandSlug: string, words: string) {
  return askCompany({ brandSlug, input: { language: "en", words } });
}

function sentAnHourAgo({ id }: { id: string }) {
  return db
    .update(tables.brandProblems)
    .set({ updatedAt: new Date(Date.now() - MS_PER_HOUR) })
    .where(eq(tables.brandProblems.id, id));
}

describe(askCompany, () => {
  it("counts the same words as one, and a press sent again only once", async () => {
    const { organization } = await brandSiteFixture();
    const { id, slug } = organization;

    const sent = await Promise.all([
      ask(slug, "Can I pay in euros?"),
      ask(slug, "can i  pay in EUROS?"),
      ask(slug, "Can I pay in euros?\u200B"),
    ]);

    const first = foundRow((await listAsks(id))[0]);

    expect(sent).toStrictEqual(sent.map(() => ({ status: "sent" })));

    await sentAnHourAgo(first);
    await ask(slug, "Can I pay in euros?");

    await expect(listAsks(id)).resolves.toMatchObject([{ askCount: 2, id: first.id }]);
  });

  it("saves nothing when there's nothing to see, or for a page that isn't live", async () => {
    const [live, draft] = await Promise.all([
      brandSiteFixture(),
      brandSiteFixture({ site: { state: "draft" } }),
    ]);

    await expect(ask(live.organization.slug, "\u200B\u2800\u3164")).resolves.toStrictEqual({
      status: "empty",
    });

    await expect(ask(draft.organization.slug, "Can I pay in euros?")).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(listAsks(live.organization.id)).resolves.toStrictEqual([]);
    await expect(listAsks(draft.organization.id)).resolves.toStrictEqual([]);
  });

  it("takes no more new ones once a day brings more than people ask, and still counts the known", async () => {
    const { organization } = await brandSiteFixture();
    const { id: organizationId, slug } = organization;
    await ask(slug, "Can I pay in euros?");

    await db
      .insert(tables.brandProblems)
      .values(
        Array.from({ length: 298 }, (_, index) => ({
          fromVisitor: true,
          identityKey: `visitor:${String(index)}`,
          language: "en",
          organizationId,
          summary: String(index),
          title: String(index),
        })),
      );

    // However many come at once, one more fits.
    const sent = await Promise.all(
      ["gold", "silver", "steel"].map((kind) => ask(slug, `Buy ${kind}`)),
    );

    expect(sent.map(({ status }) => status).toSorted()).toStrictEqual(["full", "full", "sent"]);
    await expect(ask(slug, "Can I pay in euros?")).resolves.toStrictEqual({ status: "sent" });
  });

  it("lists what visitors sent beside the tickets, the most asked first, with what answers it", async () => {
    const { organization, owner } = await brandSiteFixture();
    const organizationId = organization.id;
    const { course } = await pageLesson({ organizationId, title: "Pay in euros" });

    await ask(organization.slug, "Can I pay in euros?");
    await ask(organization.slug, "Do you ship to Peru?");
    const [euros, peru] = await listAsks(organizationId);

    await db
      .update(tables.brandProblems)
      .set({ askCount: 3, courseId: course.id })
      .where(eq(tables.brandProblems.id, foundRow(euros).id));

    await db
      .insert(tables.brandProblems)
      .values({
        identityKey: "refund",
        language: "en",
        organizationId,
        summary: "Get a refund",
        ticketCount: 2,
        title: "Get a refund",
      });

    await signInAs(owner);

    await expect(listBrandProblems({ organizationId })).resolves.toMatchObject({
      most: 3,
      problems: [
        {
          asks: 3,
          fromVisitor: true,
          lesson: { courseId: course.id, isOnPage: true, title: "Pay in euros" },
        },
        { fromVisitor: false, lesson: null, tickets: 2, title: "Get a refund" },
        { asks: 1, id: foundRow(peru).id, lesson: null },
      ],
    });

    await expect(listBrandProblems({ organizationId, waiting: true })).resolves.toMatchObject({
      problems: [{ title: "Get a refund" }, { title: "Do you ship to Peru?" }],
    });

    await db
      .update(tables.courses)
      .set({ archivedAt: new Date() })
      .where(eq(tables.courses.id, course.id));

    await expect(listBrandProblems({ organizationId })).resolves.toMatchObject({
      problems: [{ asks: 3, lesson: null }, {}, {}],
    });
  });
});
