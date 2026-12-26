import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { innerOwn } from "../_test-utils/capabilities";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { runOwnCapability } from "../access/run-own-capability";

const theirsSchema = z.object({ isTheirs: z.boolean() });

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
  const step = foundRow(await db.query.steps.findFirst({ where: { lessonId } }));

  const { id: assetId } = foundRow(
    await db
      .insert(tables.mediaAssets)
      .values({
        kind: "image",
        model: "test",
        organizationId,
        promptVersion: "test",
        reuseKey: randomUUID(),
        runId: randomUUID(),
        url: `https://files.private.blob.vercel-storage.com/${pathname}`,
        visibility: "private",
      })
      .returning(),
  );

  await db
    .update(tables.steps)
    .set({ mediaAssetId: assetId, staged: isStaged })
    .where(eq(tables.steps.id, step.id));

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
