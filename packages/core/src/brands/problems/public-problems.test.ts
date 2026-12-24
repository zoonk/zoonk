import { found, prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany } from "../../_test-utils/company-learner";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";
import { getBrandChangeReview } from "../changes/get-brand-change-review";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { getSitePage } from "../sites/get-site";
import { getSiteProduct, searchSite } from "../sites/site-content";
import { getBrandProblem } from "./get-brand-problem";

/** A company whose only problem, with its course written, came from someone outside its team. */
async function visitorProblem() {
  const { answer, organizationId, owner, problem, product } = await payingCompany();

  await found(
    prisma.orm.public.BrandProblem.where({ id: problem.id }).updateAll({ starterPosition: null }),
  );

  const [first] = answer.lessons;

  if (!first) {
    throw new Error("The answer has no lessons.");
  }

  const place = { language: "en", organizationId };

  /** Everything anyone can read without the dashboard. */
  const look = async () => {
    const [home, offered, byProblem, byLesson] = await Promise.all([
      getSitePage(place),
      getSiteProduct({ ...place, productSlug: product.slug }),
      searchSite({ ...place, query: problem.title }),
      searchSite({ ...place, query: first.lesson.title }),
    ]);

    return {
      home: home?.starters.map((starter) => starter.id),
      lesson: byLesson.lessons.some((match) => match.id === first.lesson.id),
      product: offered?.uses.map((use) => use.id),
      search: byProblem.problems.map((match) => match.id),
    };
  };

  const put = (onPage: boolean) =>
    publishBrandChanges({
      input: { fixes: [{ changes: [{ id: problem.id, model: "BrandProblem", set: { onPage } }] }] },
      organizationId,
    });

  return { look, organizationId, owner, problem, put };
}

const HIDDEN = { home: [], lesson: false, product: [], search: [] };

describe("a problem a visitor brought", () => {
  it("is on no page and in no search until someone on the team puts it there", async () => {
    const { look, organizationId, owner, problem, put } = await visitorProblem();
    const shown = { home: [problem.id], lesson: true, product: [problem.id], search: [problem.id] };

    await expect(look()).resolves.toStrictEqual(HIDDEN);

    await signInAs(owner);
    const own = { organizationId, problemId: problem.id };

    await expect(getBrandProblem(own)).resolves.toMatchObject({
      problem: { onPage: "no", summary: problem.summary },
    });

    const change = await put(true);
    const batchId = "batchId" in change ? change.batchId : "";

    expect(change).toMatchObject({ status: "published" });

    // Whoever approves reads all that goes public, not only its title.
    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      changes: [
        {
          items: [
            { after: problem.summary, part: "description" },
            { after: "public", part: "audience" },
          ],
        },
      ],
    });

    await expect(look()).resolves.toStrictEqual(shown);
    await expect(getBrandProblem(own)).resolves.toMatchObject({ problem: { onPage: "added" } });

    await undoBrandChanges({ input: { batchId }, organizationId });

    await expect(look()).resolves.toStrictEqual(HIDDEN);
  });

  it.each(["named by the course", "with the course's title"])(
    "goes public in the words of the course that answers it, %s",
    async (way) => {
      const { organizationId, owner, problem } = await visitorProblem();
      const isNamed = way === "named by the course";
      const words = { description: "Ask the day you finish.", title: "Get paid sooner" };
      const theirs = "My boss at Acme shouts";
      const title = isNamed ? theirs : words.title;

      await found(
        prisma.orm.public.BrandProblem.where({ id: problem.id }).updateAll({
          courseId: null,
          identityKey: getProblemIdentityKey(title),
          summary: theirs,
          title,
        }),
      );

      await prisma.orm.public.BrandProblemProduct.where({ problemId: problem.id }).updateAndCount({
        line: theirs,
      });

      await signInAs(owner);

      await expect(
        publishBrandChanges({
          input: {
            fixes: [
              {
                changes: [
                  {
                    create: {
                      ...words,
                      audience: "public",
                      chapters: [
                        {
                          description: "The first day.",
                          lessons: [{ description: "What to write.", title: "Send it" }],
                          title: "Ask early",
                        },
                      ],
                      language: "en",
                      ...(isNamed && { problemId: problem.id }),
                    },
                    model: "Course",
                  },
                ],
              },
            ],
          },
          organizationId,
        }),
      ).resolves.toMatchObject({ status: "published" });

      const shown = await prisma.orm.public.BrandProblem.where({ id: problem.id })
        .include("products")
        .firstOrThrow();

      expect(shown).toMatchObject({
        publishedAt: expect.any(Date),
        summary: words.description,
        title: words.title,
      });

      expect(shown.products.map(({ line }) => line)).toStrictEqual([words.description]);
    },
  );
});
