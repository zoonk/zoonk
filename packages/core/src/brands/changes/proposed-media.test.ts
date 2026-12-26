import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { beforeEach, describe, expect, it } from "vitest";
import {
  brandMemberFixture,
  signBrandChanges,
  signInAs,
  signInWithPasskey,
} from "../../_test-utils/brand-member";
import { logInCommandLine, sendNoToken } from "../../_test-utils/brand-tool";
import { companyChange } from "../../_test-utils/company-change-cases";
import { setAiPrice } from "../../_test-utils/company-learner";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { recordFixMedia } from "../../content-fixes/prepare-content-fix-media";
import { holdFixMedia } from "../billing/hold-fix-media";
import { approveBrandChanges } from "./decide-brand-changes";
import { getBrandChangeReview } from "./get-brand-change-review";
import { makeProposedMedia } from "./make-proposed-media";
import { proposeBrandChanges } from "./propose-brand-changes";
import { publishBrandChanges } from "./publish-brand-changes";

const PICTURE = { alt: "An unpaid invoice on a desk", prompt: "One invoice on a wooden desk" };

function toInput(world: CompanyWorld, { picture }: { picture: boolean }) {
  const change = structuredClone(companyChange("Lesson setScreens", world)) as {
    setScreens: { screens: { id: string; picture?: typeof PICTURE }[] };
  };

  const screen = change.setScreens.screens.find(({ id }) => id === world.screens.explanation.id);

  if (picture && screen) {
    screen.picture = PICTURE;
  }

  return { fixes: [{ changes: [change] }] };
}

async function payingWorld() {
  const world = await companyWorld();

  await db
    .update(tables.subscriptions)
    .set({
      periodEnd: new Date(Date.now() + 10_000_000),
      periodStart: new Date(Date.now() - 10_000),
      plan: "company",
    })
    .where(eq(tables.subscriptions.referenceId, world.organizationId));

  return world;
}

async function proposeByTool(world: CompanyWorld, { picture = true }: { picture?: boolean } = {}) {
  await logInCommandLine(world.owner);

  const result = await proposeBrandChanges({
    input: toInput(world, { picture }),
    organizationId: world.organizationId,
  });

  if (result.status !== "proposed") {
    throw new Error(`Expected a proposal, got ${JSON.stringify(result)}`);
  }

  const [fix] = await db.query.contentFixes.findMany({ where: { batchId: result.batchId } });

  if (!fix) {
    throw new Error("Expected a fix");
  }

  sendNoToken();
  return { batchId: result.batchId, fix };
}

function countOwed(fixId: string) {
  return db.$count(
    tables.followUps,
    matching.followUps({ key: fixId, kind: "prepareContentFixMedia" }),
  );
}

function readHolds(organizationId: string) {
  return db.$count(tables.brandHolds, eq(tables.brandHolds.organizationId, organizationId));
}

describe("a picture an AI tool asks for", () => {
  beforeEach(() => setAiPrice());

  it("costs nothing until someone who may approve asks for it, then once", async () => {
    const world = await payingWorld();
    const { organizationId, owner } = world;
    const [first, repeated] = [await proposeByTool(world), await proposeByTool(world)];
    const { batchId, fix } = first;

    await expect(holdFixMedia(fix.id)).resolves.toStrictEqual({ status: "waiting" });
    await expect(holdFixMedia(repeated.fix.id)).resolves.toStrictEqual({ status: "waiting" });
    await expect(countOwed(fix.id)).resolves.toBe(0);
    await expect(readHolds(organizationId)).resolves.toBe(0);

    const { user: member } = await brandMemberFixture({ organizationId, role: "member" });
    await signInAs(member);

    await expect(makeProposedMedia({ batchId, organizationId })).resolves.toStrictEqual({
      status: "forbidden",
    });

    await logInCommandLine(owner);

    await expect(makeProposedMedia({ batchId, organizationId })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    sendNoToken();
    await signInAs(owner);

    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      changes: [
        { media: "needed", newMedia: [{ about: PICTURE.alt, kind: "picture", url: null }] },
      ],
      mediaCents: 2,
      waitingIds: [],
    });

    await Promise.all([
      makeProposedMedia({ batchId, organizationId }),
      makeProposedMedia({ batchId, organizationId }),
    ]);

    await expect(countOwed(fix.id)).resolves.toBe(1);
    await expect(holdFixMedia(fix.id)).resolves.toMatchObject({ status: "ready" });
    await expect(readHolds(organizationId)).resolves.toBe(1);
    await expect(holdFixMedia(repeated.fix.id)).resolves.toStrictEqual({ status: "waiting" });

    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      changes: [{ media: "waiting" }],
      mediaCents: 0,
    });
  });

  it("never starts for another company, even when a filter is sent for its id", async () => {
    const [world, other] = await Promise.all([payingWorld(), payingWorld()]);
    const { batchId, fix } = await proposeByTool(world);
    await signInAs(other.owner);

    // Matches the attacker's own company and everyone else's.
    const filter = { ne: randomUUID() } as unknown as string;

    await Promise.all(
      [world.organizationId, filter].map((organizationId) =>
        makeProposedMedia({ batchId, organizationId }),
      ),
    );

    await expect(countOwed(fix.id)).resolves.toBe(0);
    await expect(holdFixMedia(fix.id)).resolves.toStrictEqual({ status: "waiting" });
  });

  it("is approved with a passkey only once it's there to see", async () => {
    const world = await payingWorld();
    const { organizationId, owner } = world;
    const { batchId, fix } = await proposeByTool(world);
    const key = await signInWithPasskey(owner);
    const early = await getBrandChangeReview({ batchId });

    await expect(
      approveBrandChanges({
        batchId,
        fixIds: [fix.id],
        organizationId,
        reviewed: "reviewed" in early ? early.reviewed : "",
      }),
    ).resolves.toStrictEqual({ status: "changed" });

    await makeProposedMedia({ batchId, organizationId });

    const asset = await mediaAssetFixture();

    const [need] = fix.media as { need: { key: string } }[];
    const mediaKey = need?.need.key ?? "";

    await recordFixMedia({
      fixId: fix.id,
      key: mediaKey,
      result: { key: mediaKey, kind: "picture", mediaAssetId: asset.id, url: asset.url },
    });

    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      changes: [{ media: "ready", newMedia: [{ kind: "picture", url: asset.url }] }],
      waitingIds: [fix.id],
    });

    const signed = await signBrandChanges({ batchId, key, organizationId });

    await expect(approveBrandChanges(signed)).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
    });
  });

  it("never holds up a tool's text edit, and starts at once for a person's own", async () => {
    const world = await payingWorld();
    const { organizationId, owner } = world;
    const { batchId } = await proposeByTool(world, { picture: false });
    await signInAs(owner);

    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      mediaCents: 0,
      waitingIds: [expect.any(String)],
    });

    const own = await publishBrandChanges({
      input: toInput(world, { picture: true }),
      organizationId,
    });

    expect(own.status).toBe("preparing");

    const fix = foundRow(
      await db.query.contentFixes.findFirst({
        where: { batchId: "batchId" in own ? own.batchId : "" },
      }),
    );

    await expect(countOwed(fix.id)).resolves.toBe(1);
    await expect(holdFixMedia(fix.id)).resolves.toMatchObject({ status: "ready" });
  });

  it("says whether the change took it, since one taken back meanwhile takes nothing", async () => {
    const { fix } = await proposeByTool(await payingWorld());
    const asset = await mediaAssetFixture();

    const [need] = fix.media as { need: { key: string } }[];
    const key = need?.need.key ?? "";

    const save = () =>
      recordFixMedia({
        fixId: fix.id,
        key,
        result: { key, kind: "picture", mediaAssetId: asset.id, url: asset.url },
      });

    const setStatus = (status: "proposed" | "withdrawn") =>
      db
        .update(tables.contentFixes)
        .set({ mediaOwedAt: new Date(), status })
        .where(eq(tables.contentFixes.id, fix.id));

    await setStatus("withdrawn");

    await expect(save()).resolves.toBe(false);

    await setStatus("proposed");

    await expect(save()).resolves.toBe(true);
    await expect(save()).resolves.toBe(true);
  });
});
