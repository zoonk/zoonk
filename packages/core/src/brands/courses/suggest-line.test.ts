import { rewriteLessonLine } from "@zoonk/ai/tasks/brands/rewrite-lesson-line";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { setAiPrice } from "../../_test-utils/company-learner";
import { companyWorld } from "../../_test-utils/company-world";
import { getBrandLesson } from "./get-brand-lesson";
import { suggestLine } from "./suggest-line";

vi.mock("@zoonk/ai/tasks/brands/rewrite-lesson-line", () => ({ rewriteLessonLine: vi.fn() }));

const REWRITTEN = "Send the reminder today.";

async function pickLine(world: { lessonId: string; organizationId: string }) {
  const answer = await getBrandLesson(world);
  const screens = answer.status === "ready" ? answer.lesson.screens : [];

  const [line] = screens.flatMap((screen) =>
    screen.texts.filter((text) => text.canEdit).map((text) => ({ ...text, screenId: screen.id })),
  );

  if (!line) {
    throw new Error("Expected a line someone can edit");
  }

  const { path, screenId, text } = line;
  return { lessonId: world.lessonId, line: text, path, request: "warmer", screenId };
}

/** The month the company is being billed for, which its limit is counted in. */
async function openMonth(organizationId: string) {
  await prisma.subscription.updateMany({
    data: {
      periodEnd: new Date(Date.now() + MS_PER_DAY),
      periodStart: new Date(Date.now() - MS_PER_DAY),
    },
    where: { referenceId: organizationId },
  });
}

describe(suggestLine, () => {
  beforeEach(() => {
    setAiPrice();

    vi.mocked(rewriteLessonLine)
      .mockReset()
      .mockResolvedValue({
        data: { fits: true, text: REWRITTEN },
        provenance: {} as never,
        systemPrompt: "",
        usage: {} as never,
        userPrompt: "",
      });
  });

  it("gives back a draft and changes nothing, on the company's bill", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const ask = await pickLine(world);
    const { organizationId } = world;

    await openMonth(organizationId);

    await expect(suggestLine({ ask, organizationId })).resolves.toStrictEqual({
      status: "ready",
      text: REWRITTEN,
    });

    await expect(pickLine(world)).resolves.toMatchObject({ line: ask.line });

    const [hold] = await prisma.brandHold.findMany({ where: { organizationId } });

    expect(hold?.settledAt).toBeInstanceOf(Date);

    // The lesson can be the team's alone, so no provider that trains on it may read it.
    expect(rewriteLessonLine).toHaveBeenCalledWith(
      expect.objectContaining({
        analytics: expect.objectContaining({ contentScope: "personal", holdId: hold?.id }),
      }),
    );
  });

  it("asks nothing for another company's lesson, or at a full monthly limit", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    await signInAs(world.owner);
    const ask = await pickLine(world);

    await signInAs(other.owner);

    await expect(suggestLine({ ask, organizationId: other.organizationId })).resolves.toStrictEqual(
      { status: "notFound" },
    );

    await expect(suggestLine({ ask, organizationId: world.organizationId })).resolves.toStrictEqual(
      { status: "notFound" },
    );

    await signInAs(world.owner);
    await openMonth(world.organizationId);

    await prisma.brandSite.update({
      data: { monthlyLimitMicros: 1 },
      where: { organizationId: world.organizationId },
    });

    await expect(suggestLine({ ask, organizationId: world.organizationId })).resolves.toStrictEqual(
      { status: "limitReached" },
    );

    expect(rewriteLessonLine).not.toHaveBeenCalled();
  });
});
