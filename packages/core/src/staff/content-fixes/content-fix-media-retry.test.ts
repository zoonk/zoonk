import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { languageLessonFixture, lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it } from "vitest";
import { proposeFix, signInApprover, signInProposer } from "./_test-utils/content-fix-steps";
import { iconRunId } from "./prepare-content-fix-media";
import { retryContentFixMedia } from "./retry-content-fix-media";

/** Icon names are lowercase English words, so a unique one is spelled in letters. */
function uniqueIconName(): string {
  const letters = randomUUID()
    .replaceAll("-", "")
    .replaceAll(/\d/gu, (digit) => "abcdefghij"[Number(digit)] ?? "a");

  return `retried ${letters}`;
}

describe("retrying a fix's failed media", () => {
  it("draws again an idea icon another run failed to draw", async () => {
    const { word } = await languageLessonFixture();
    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: word.id, model: "Word", revoice: true }],
      reason: "The clip says another word.",
    });

    const name = uniqueIconName();
    const key = `ideaIcon:${name}`;
    const need = { description: "A drawing of the idea.", name, searchWords: ["idea"] };

    const icon = await lessonIconFixture({
      name,
      runId: "an earlier fix",
      smallUrl: null,
      status: "failed",
      url: null,
    });

    await prisma.contentFix.update({
      data: { media: [{ need: { key, kind: "ideaIcon", need }, result: "failed" }] },
      where: { id: fix.id },
    });

    await signInApprover();

    await expect(retryContentFixMedia(fix.id)).resolves.toStrictEqual({
      retried: 1,
      status: "retried",
    });

    await expect(
      prisma.lessonIcon.findUniqueOrThrow({
        select: { runId: true, status: true },
        where: { id: icon.id },
      }),
    ).resolves.toStrictEqual({ runId: iconRunId({ fixId: fix.id, key }), status: "running" });
  });
});
