import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { addSaying } from "./add-saying";
import { editSaying, removeSaying } from "./change-saying";
import { getHowYouLearn } from "./get-how-you-learn";

async function learner() {
  const user = await userFixture();

  const [active, archived] = await Promise.all([
    goalFixture({ userId: user.id }),
    goalFixture({ status: "archived", userId: user.id }),
  ]);

  await prisma.userLearningProfile.create({ data: { activeGoalId: active.id, userId: user.id } });
  mockSession(user.id);

  return { active, archived, user };
}

const owedLenses = (userId: string) =>
  prisma.followUp.findMany({ select: { key: true }, where: { kind: "compileGoalLens", userId } });

describe("a learner's sayings", () => {
  it("keeps the words as written and owes a lens to each goal it reaches", async () => {
    const { active, user } = await learner();

    const added = await addSaying({ text: "  For visuals, do mathematical visuals " });

    expect(added).toMatchObject({
      saying: { goalId: null, source: "settings", text: "For visuals, do mathematical visuals" },
      status: "saved",
    });

    await expect(owedLenses(user.id)).resolves.toStrictEqual([{ key: active.id }]);

    await expect(getHowYouLearn()).resolves.toMatchObject({
      order: { followsStudy: true, goalId: active.id, setBy: null, value: "tryFirst" },
      sayings: [{ text: "For visuals, do mathematical visuals" }],
    });
  });

  it("edits and removes only the learner's own sayings", async () => {
    const mine = await learner();
    const theirs = await learner();
    const saying = await addSaying({ text: "Use football examples" });

    if (saying.status !== "saved") {
      throw new Error("Expected a saved saying");
    }

    mockSession(mine.user.id);

    await expect(
      editSaying({ id: saying.saying.id, input: { text: "Use chess examples" } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(removeSaying({ id: saying.saying.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(theirs.user.id);

    await expect(
      editSaying({ id: saying.saying.id, input: { text: "Use chess examples" } }),
    ).resolves.toMatchObject({ saying: { text: "Use chess examples" }, status: "saved" });

    await expect(removeSaying({ id: saying.saying.id })).resolves.toStrictEqual({
      status: "saved",
    });

    await expect(getHowYouLearn()).resolves.toMatchObject({ sayings: [] });
  });

  it("refuses a goal that isn't the learner's", async () => {
    const other = await learner();
    await learner();

    await expect(
      addSaying({ goalId: other.active.id, text: "Shorter lessons" }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
