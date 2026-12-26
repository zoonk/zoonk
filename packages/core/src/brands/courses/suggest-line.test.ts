import { rewriteLessonLine } from "@zoonk/ai/tasks/brands/rewrite-lesson-line";
import { db, eq, tables } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { setAiPrice } from "../../_test-utils/company-learner";
import { companyWorld } from "../../_test-utils/company-world";
import { signedInAs } from "../../teams/_test-utils/sign-in";
import { readPaid, spendOn } from "../../teams/_test-utils/spend-on";
import { makeCourse } from "../../teams/_test-utils/teams-courses";
import { makeTeamsWorld } from "../../teams/_test-utils/teams-world";
import { suggestLine } from "./suggest-line";

vi.mock("@zoonk/ai/tasks/brands/rewrite-lesson-line", () => ({ rewriteLessonLine: vi.fn() }));

const REWRITTEN = "Send the reminder today.";

function askAbout({ lessonId }: { lessonId: string }) {
  const line = "Send a reminder";

  return {
    lessonId,
    line,
    request: "warmer",
    role: "title",
    screen: `${line}\nThree days before.`,
  };
}

/** The month the company is being billed for, which its limit is counted in. */
async function openMonth(organizationId: string) {
  await db
    .update(tables.subscriptions)
    .set({
      periodEnd: new Date(Date.now() + MS_PER_DAY),
      periodStart: new Date(Date.now() - MS_PER_DAY),
    })
    .where(eq(tables.subscriptions.referenceId, organizationId));
}

describe(suggestLine, () => {
  beforeEach(() => {
    setAiPrice();

    vi.mocked(rewriteLessonLine)
      .mockReset()
      .mockResolvedValue(taskResult({ fits: true, text: REWRITTEN }));
  });

  it("gives back a draft, on the company's bill", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const ask = askAbout(world);
    const { organizationId } = world;

    await openMonth(organizationId);

    await expect(suggestLine({ ask, organizationId })).resolves.toStrictEqual({
      status: "ready",
      text: REWRITTEN,
    });

    const [hold] = await db.query.brandHolds.findMany({ where: { organizationId } });

    expect(hold?.settledAt).toBeInstanceOf(Date);

    // The lesson can be the team's alone, so no provider that trains on it may read it.
    expect(rewriteLessonLine).toHaveBeenCalledWith(
      expect.objectContaining({
        analytics: expect.objectContaining({ contentScope: "personal", holdId: hold?.id }),
      }),
    );
  });

  it("is paid by a company of Teams once it answers, and never when it couldn't", async () => {
    const { organizationId, people } = await makeTeamsWorld();
    const { lessonIds } = await makeCourse({ organizationId });
    const ask = askAbout({ lessonId: lessonIds[0] ?? "" });
    const press = () => signedInAs(people.maya.userId, () => suggestLine({ ask, organizationId }));

    vi.mocked(rewriteLessonLine).mockImplementation(async ({ analytics }) => {
      await spendOn(analytics?.holdId ?? "", 4000);
      return taskResult({ fits: true, text: REWRITTEN });
    });

    await expect(press()).resolves.toMatchObject({ status: "ready" });
    await expect(readPaid(organizationId)).resolves.toStrictEqual({ lines: [4000], reserved: 0 });

    vi.mocked(rewriteLessonLine).mockRejectedValue(new Error("Provider unavailable"));

    await expect(press()).rejects.toThrow("Provider unavailable");
    await expect(readPaid(organizationId)).resolves.toStrictEqual({ lines: [4000], reserved: 0 });
  });

  it("asks nothing for another company's lesson, or at a full monthly limit", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    await signInAs(world.owner);
    const ask = askAbout(world);

    await signInAs(other.owner);

    await expect(suggestLine({ ask, organizationId: other.organizationId })).resolves.toStrictEqual(
      { status: "notFound" },
    );

    await expect(suggestLine({ ask, organizationId: world.organizationId })).resolves.toStrictEqual(
      { status: "notFound" },
    );

    await signInAs(world.owner);
    await openMonth(world.organizationId);

    await db
      .update(tables.brandSites)
      .set({ monthlyLimitMicros: 1n })
      .where(eq(tables.brandSites.organizationId, world.organizationId));

    await expect(suggestLine({ ask, organizationId: world.organizationId })).resolves.toStrictEqual(
      { status: "limitReached" },
    );

    expect(rewriteLessonLine).not.toHaveBeenCalled();
  });
});
