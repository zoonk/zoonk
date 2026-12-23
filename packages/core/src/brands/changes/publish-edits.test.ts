import { prisma } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { setBrandLanguage } from "../pages/manage";
import { publishEdits } from "./publish-edits";

vi.mock("../pages/start-pages", () => ({ startPages: vi.fn() }));

/** What two people sent from the same page, one after the other. */
function publish(organizationId: string, edit: object) {
  return publishEdits({ edits: [edit], organizationId });
}

describe(publishEdits, () => {
  it("never writes over a job's words or a chapter's order someone else just changed", async () => {
    const { chapterId, lessonId, opening, organizationId, otherLessonId, owner } =
      await companyWorld();

    await signInAs(owner);

    const job = {
      id: opening.id,
      model: "BrandOpening",
      was: { place: null, title: opening.title },
    };

    await publish(organizationId, { ...job, set: { title: "Support lead" } });

    await expect(
      publish(organizationId, { ...job, set: { place: "Porto", title: "Support" } }),
    ).resolves.toMatchObject({ kept: ["title"], status: "published" });

    await expect(
      prisma.brandOpening.findUniqueOrThrow({ where: { id: opening.id } }),
    ).resolves.toMatchObject({ place: "Porto", title: "Support lead" });

    const order = {
      id: chapterId,
      model: "Chapter",
      was: { setLessons: [lessonId, otherLessonId] },
    };

    await expect(
      publish(organizationId, { ...order, setLessons: [otherLessonId, lessonId] }),
    ).resolves.toMatchObject({ status: "published" });

    await expect(
      publish(organizationId, { ...order, setLessons: [lessonId, otherLessonId] }),
    ).resolves.toStrictEqual({ status: "changed" });
  });

  it("refuses an edit that doesn't say what the person saw", async () => {
    const { chapterId, lessonId, opening, organizationId, owner } = await companyWorld();
    await signInAs(owner);

    await expect(
      publish(organizationId, {
        id: opening.id,
        model: "BrandOpening",
        set: { title: "Support lead" },
        was: {},
      }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(
      publish(organizationId, { id: chapterId, model: "Chapter", setLessons: [lessonId], was: {} }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });
});

describe(setBrandLanguage, () => {
  it("keeps the language another admin just added, and always the main one", async () => {
    const { organizationId, owner } = await companyWorld();
    await signInAs(owner);

    await setBrandLanguage({ language: "es", on: true, organizationId });
    await setBrandLanguage({ language: "fr", on: true, organizationId });
    await setBrandLanguage({ language: "en", on: false, organizationId });

    await expect(
      prisma.brandSite.findUniqueOrThrow({ where: { organizationId } }),
    ).resolves.toMatchObject({ languages: ["en", "es", "fr"] });
  });
});
