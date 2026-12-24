import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { innerOwn } from "../_test-utils/capabilities";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { runOwnCapability } from "../access/run-own-capability";

const theirsSchema = z.object({ isTheirs: z.boolean() });

/** A picture on one screen of a lesson, at an address of its own. */
async function addPicture({
  isStaged = false,
  lessonId,
  organizationId,
}: {
  isStaged?: boolean;
  lessonId: string;
  organizationId: string;
}) {
  const pathname = `images/${organizationId}/${randomUUID()}.webp`;
  const step = await prisma.step.findFirstOrThrow({ where: { lessonId } });

  const { id: assetId } = await prisma.mediaAsset.create({
    data: {
      kind: "image",
      model: "test",
      organizationId,
      promptVersion: "test",
      reuseKey: randomUUID(),
      runId: randomUUID(),
      url: `https://files.private.blob.vercel-storage.com/${pathname}`,
      visibility: "private",
    },
  });

  await prisma.step.update({
    data: { mediaAssetId: assetId, staged: isStaged },
    where: { id: step.id },
  });

  return pathname;
}

describe("a private picture of a lesson", () => {
  let world: TeamsWorld;

  const opens = async (persona: "carla" | "nina", pathname: string) => {
    const outcome = await world.as(persona, () =>
      runOwnCapability({
        capability: innerOwn("seeLessonFile"),
        company: world.address,
        sent: { pathname },
      }),
    );

    return outcome.status === "ready" && theirsSchema.parse(outcome.data).isTheirs;
  };

  beforeAll(async () => {
    world = await makeTeamsWorld();
  }, 60_000);

  it("opens to whoever was given its course, and to nobody else there", async () => {
    const pathname = await addPicture({
      lessonId: world.refunds.lessons[0]?.id ?? "",
      organizationId: world.organizationId,
    });

    await expect(opens("nina", pathname)).resolves.toBe(true);
    await expect(opens("carla", pathname)).resolves.toBe(false);
  });

  it("stays closed while its screen isn't published", async () => {
    const pathname = await addPicture({
      isStaged: true,
      lessonId: world.refunds.lessons[1]?.id ?? "",
      organizationId: world.organizationId,
    });

    await expect(opens("nina", pathname)).resolves.toBe(false);
  });
});
