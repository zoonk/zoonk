import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { findAnsweringProblemId } from "./_utils/merged-problems";
import { getBrandProblem } from "./get-brand-problem";
import { listBrandProblems } from "./list-brand-problems";

type Company = { organizationId: string };

async function askedProblem({
  language = "en",
  organizationId,
  title,
}: Company & { language?: string; title: string }) {
  const [problem, user] = await Promise.all([
    db
      .insert(tables.brandProblems)
      .values({
        answerable: false,
        identityKey: randomUUID(),
        language,
        organizationId,
        summary: title,
        ticketCount: 2,
        title,
      })
      .returning()
      .then(foundRow),
    userFixture(),
  ]);

  const goal = await goalFixture({ brandProblemId: problem.id, organizationId, userId: user.id });
  return { ...problem, goal, user };
}

function merge({ id, into, organizationId }: Company & { id: string; into: string | null }) {
  return publishBrandChanges({
    input: { fixes: [{ changes: [{ id, model: "BrandProblem", set: { mergedIntoId: into } }] }] },
    organizationId,
  });
}

function countsOf(list: Awaited<ReturnType<typeof listBrandProblems>>) {
  const problems =
    list.status === "ready" ? [...list.waiting.problems, ...list.answered.problems] : [];

  return Object.fromEntries(
    problems.map(({ people, tickets, title }) => [title, [people, tickets]]),
  );
}

describe("two problems that are the same one", () => {
  it("counts a chain of merges as one, and takes out only the step someone undoes", async () => {
    const { organizationId, owner } = await companyWorld();

    const [first, second, third] = await Promise.all(
      ["First", "Second", "Third"].map((title) => askedProblem({ organizationId, title })),
    );

    if (!first || !second || !third) {
      throw new Error("Expected three problems");
    }

    // The same person brought two of them, and is one person once they count together.
    await goalFixture({ brandProblemId: second.id, organizationId, userId: first.user.id });
    await signInAs(owner);

    await merge({ id: first.id, into: second.id, organizationId });
    const step = await merge({ id: second.id, into: third.id, organizationId });

    expect(countsOf(await listBrandProblems({ organizationId }))).toMatchObject({ Third: [3, 6] });

    await expect(db.query.goals.findFirst({ where: { id: first.goal.id } })).resolves.toMatchObject(
      { brandProblemId: first.id, title: first.goal.title },
    );

    // Nothing can end up inside itself.
    await expect(merge({ id: third.id, into: first.id, organizationId })).resolves.toMatchObject({
      status: "invalid",
    });

    await undoBrandChanges({
      input: { batchId: "batchId" in step ? step.batchId : "" },
      organizationId,
    });

    expect(countsOf(await listBrandProblems({ organizationId }))).toMatchObject({
      Second: [2, 4],
      Third: [1, 2],
    });

    await expect(getBrandProblem({ organizationId, problemId: second.id })).resolves.toMatchObject({
      problem: { merged: [{ title: "First" }], mergedInto: null },
    });
  });

  it("never makes a circle when two people merge the same two at once", async () => {
    const { organizationId, owner } = await companyWorld();

    const [left, right] = await Promise.all([
      askedProblem({ organizationId, title: "Left" }),
      askedProblem({ organizationId, title: "Right" }),
    ]);

    await signInAs(owner);

    await Promise.all([
      merge({ id: left.id, into: right.id, organizationId }),
      merge({ id: right.id, into: left.id, organizationId }),
    ]);

    await expect(
      db.$count(
        tables.brandProblems,
        matching.brandProblems({
          id: { in: [left.id, right.id] },
          mergedIntoId: { isNotNull: true },
        }),
      ),
    ).resolves.toBe(1);
  });

  it("refuses another company's problem and another language's", async () => {
    const [mine, theirs] = await Promise.all([companyWorld(), companyWorld()]);
    const { organizationId } = mine;

    const [problem, portuguese] = await Promise.all([
      askedProblem({ organizationId, title: "Mine" }),
      askedProblem({ language: "pt", organizationId, title: "Meu" }),
    ]);

    await signInAs(mine.owner);

    const answers = await Promise.all(
      [theirs.problem.id, portuguese.id, problem.id].map((into) =>
        merge({ id: problem.id, into, organizationId }),
      ),
    );

    expect(answers.map(({ status }) => status)).toStrictEqual(["invalid", "invalid", "invalid"]);
  });

  it("sends new people to the lessons that exist, whichever problem has them", async () => {
    const { organizationId, owner, problem } = await companyWorld();
    const unanswered = await askedProblem({ organizationId, title: "Unanswered" });
    await signInAs(owner);

    await merge({ id: problem.id, into: unanswered.id, organizationId });

    await expect(findAnsweringProblemId(problem.id)).resolves.toBe(problem.id);

    await db
      .update(tables.brandProblems)
      .set({ answerable: true })
      .where(eq(tables.brandProblems.id, unanswered.id));

    await expect(findAnsweringProblemId(problem.id)).resolves.toBe(unanswered.id);
  });
});
