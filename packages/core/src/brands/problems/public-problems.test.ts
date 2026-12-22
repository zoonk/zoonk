import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany } from "../../_test-utils/company-learner";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { getSitePage } from "../sites/get-site";
import { getSiteProduct, searchSite } from "../sites/site-content";
import { getBrandProblem } from "./get-brand-problem";

/** A company whose only problem, with its course written, came from someone outside its team. */
async function visitorProblem() {
  const { answer, organizationId, owner, problem, product } = await payingCompany();
  await prisma.brandProblem.update({ data: { starterPosition: null }, where: { id: problem.id } });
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
      lesson: byLesson.lessons.some((found) => found.id === first.lesson.id),
      product: offered?.uses.map((use) => use.id),
      search: byProblem.problems.map((found) => found.id),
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

    await expect(getBrandProblem(own)).resolves.toMatchObject({ problem: { onPage: "no" } });

    const change = await put(true);

    expect(change).toMatchObject({ status: "published" });
    await expect(look()).resolves.toStrictEqual(shown);
    await expect(getBrandProblem(own)).resolves.toMatchObject({ problem: { onPage: "added" } });

    await undoBrandChanges({
      input: { batchId: "batchId" in change ? change.batchId : "" },
      organizationId,
    });

    await expect(look()).resolves.toStrictEqual(HIDDEN);
  });
});
