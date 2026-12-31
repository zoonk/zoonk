import { db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { describe, expect, it } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { deleteExpiredAttachments } from "../attachments/delete-expired-attachments";
import { type LessonDraft } from "./draft-contract";
import { dropLessonDraft } from "./drop-lesson-draft";
import { getLessonDraft } from "./get-lesson-draft";
import { saveLessonDraft } from "./save-lesson-draft";
import { startLessonDraft } from "./start-lesson-draft";

const EMPTY: LessonDraft = {
  action: { label: "", url: "" },
  kind: "howTo",
  language: "en",
  problemId: null,
  productId: null,
  screens: [],
  title: "Send an invoice",
};

function screen(text: string, id: string = crypto.randomUUID()) {
  return { alt: "", frame: null, id, pictureId: null, ring: null, text, type: "picture" as const };
}

/** Sent long enough ago to be deleted, unless something keeps it. */
async function picture(organizationId: string) {
  const { id } = foundRow(
    await db
      .insert(tables.brandAttachments)
      .values({
        digest: "digest",
        expiresAt: new Date(0),
        height: 800,
        organizationId,
        url: `private/${crypto.randomUUID()}.webp`,
        width: 400,
      })
      .returning(),
  );

  return id;
}

const manyScreens = () => Array.from({ length: 30 }, (_, index) => screen(String(index)));

async function company() {
  const { organization, owner } = await brandSiteFixture();
  await signInAs(owner);
  return { organizationId: organization.id, owner };
}

describe("a lesson someone at a company is making", () => {
  it("joins what two people wrote, and nobody at another company reads it", async () => {
    const { organizationId, owner } = await company();
    const id = crypto.randomUUID();
    const draft = { ...EMPTY, screens: [screen("One"), screen("Two")] };

    await expect(startLessonDraft({ input: { draft, id }, organizationId })).resolves.toStrictEqual(
      { status: "started" },
    );

    const [one, two] = draft.screens;
    const mine = { ...draft, screens: [{ ...one, text: "Mine" }, two] };
    const theirs = { ...draft, screens: [one, { ...two, text: "Theirs" }] };

    await saveLessonDraft({ input: { draft: mine, id, was: draft }, organizationId });

    const teammate = await brandMemberFixture({ organizationId, role: "member" });
    await signInAs(teammate.user);

    await expect(
      saveLessonDraft({ input: { draft: theirs, id, was: draft }, organizationId }),
    ).resolves.toMatchObject({
      draft: { screens: [{ text: "Mine" }, { text: "Theirs" }] },
      status: "saved",
      theirs: [],
    });

    const other = await company();

    await expect(getLessonDraft({ id, ...other })).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      saveLessonDraft({ input: { draft, id, was: draft }, organizationId: other.organizationId }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(owner);

    await expect(getLessonDraft({ id, organizationId })).resolves.toMatchObject({
      lesson: { canEdit: true, course: null, draft: { screens: [{ text: "Mine" }, {}] } },
    });
  });

  it("gives a company without a plan one lesson, however many it starts at once", async () => {
    const { organizationId } = await company();

    const start = () =>
      startLessonDraft({ input: { draft: EMPTY, id: crypto.randomUUID() }, organizationId });

    const started = await Promise.all([start(), start(), start()]);

    expect(started.map(({ status }) => status).toSorted()).toStrictEqual([
      "started",
      "subscriptionNeeded",
      "subscriptionNeeded",
    ]);

    await subscriptionFixture({ plan: "brand", referenceId: organizationId });

    await expect(start()).resolves.toStrictEqual({ status: "started" });
  });

  it("never starts a lesson under the id of one that exists", async () => {
    const { organizationId } = await company();
    const [course] = await db.query.courses.findMany({ columns: { id: true }, limit: 1 });

    await expect(
      startLessonDraft({ input: { draft: EMPTY, id: course?.id }, organizationId }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });

  it("refuses screens past what a draft holds instead of keeping one nobody can open", async () => {
    const { organizationId } = await company();
    const id = crypto.randomUUID();

    await startLessonDraft({
      input: { draft: { ...EMPTY, screens: manyScreens() }, id },
      organizationId,
    });

    await expect(
      saveLessonDraft({
        input: { draft: { ...EMPTY, screens: manyScreens() }, id, was: EMPTY },
        organizationId,
      }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(getLessonDraft({ id, organizationId })).resolves.toMatchObject({
      status: "ready",
    });
  });

  it("keeps a draft's picture for as long as the draft is there", async () => {
    const { organizationId } = await company();
    const id = crypto.randomUUID();
    const [used, unused] = await Promise.all([picture(organizationId), picture(organizationId)]);
    const draft = { ...EMPTY, screens: [{ ...screen("One"), pictureId: used }] };

    await startLessonDraft({ input: { draft, id }, organizationId });
    await deleteExpiredAttachments();

    const left = () =>
      db.query.brandAttachments
        .findMany({ columns: { id: true }, where: { id: { in: [used, unused] } } })
        .then((rows) => rows.map((row) => row.id));

    await expect(left()).resolves.toStrictEqual([used]);

    // What it said last, for whoever takes that back.
    await expect(dropLessonDraft({ id, organizationId })).resolves.toStrictEqual({
      draft,
      status: "dropped",
    });

    await deleteExpiredAttachments();

    await expect(left()).resolves.toStrictEqual([]);
  });
});
