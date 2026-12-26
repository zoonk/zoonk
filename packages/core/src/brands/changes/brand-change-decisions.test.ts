import { randomUUID } from "node:crypto";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import {
  brandMemberFixture,
  signBrandChanges,
  signInAs,
  signInWithPasskey,
} from "../../_test-utils/brand-member";
import { companyChange } from "../../_test-utils/company-change-cases";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import * as applying from "../../content-fixes/_utils/apply-approved-fix";
import { getContentFixApprovalOptions } from "../../content-fixes/decide-content-fix";
import {
  approveBrandChanges,
  rejectBrandChanges,
  resumeBrandChanges,
  withdrawBrandChanges,
} from "./decide-brand-changes";
import { getBrandChangeReview } from "./get-brand-change-review";
import { proposeBrandChanges } from "./propose-brand-changes";
import { toPublishAnswer } from "./publish-answer";
import {
  publishBrandChanges,
  publishPreparedChanges,
  undoBrandChanges,
} from "./publish-brand-changes";

const TITLE = "Get paid this week";

function titleOf(lessonId: string) {
  return db.query.lessons
    .findFirst({ columns: { title: true }, where: { id: lessonId } })
    .then(foundRow);
}

function rename(world: CompanyWorld, title = TITLE) {
  return {
    fixes: [{ changes: [{ id: world.lessonId, model: "Lesson", set: { title } }] }],
    reason: "Shorter.",
  };
}

/** A batch an AI proposed for the owner, as `proposeBrandChanges` stores one from a tool's login. */
async function proposedByAi(world: CompanyWorld, input: object = rename(world)): Promise<string> {
  await signInAs(world.owner);
  const result = await proposeBrandChanges({ input, organizationId: world.organizationId });

  if (result.status !== "proposed") {
    throw new Error(`Expected a proposal, got ${JSON.stringify(result)}`);
  }

  await db
    .update(tables.contentFixes)
    .set({ proposerClientId: "claude" })
    .where(eq(tables.contentFixes.batchId, result.batchId));

  return result.batchId;
}

async function waitingBatch() {
  const world = await companyWorld();
  const batchId = await proposedByAi(world);
  const key = await signInWithPasskey(world.owner);
  return { batchId, key, organizationId: world.organizationId, world };
}

describe("approving what an AI proposed", () => {
  it("applies once under a double click, and never by hand", async () => {
    const { batchId, key, organizationId, world } = await waitingBatch();

    await expect(publishPreparedChanges({ batchId, organizationId })).resolves.toMatchObject({
      status: "notFound",
    });

    const signed = await signBrandChanges({ batchId, key, organizationId });
    const answers = await Promise.all([approveBrandChanges(signed), approveBrandChanges(signed)]);

    expect(answers.filter((answer) => answer.status === "decided")).toHaveLength(1);
    await expect(titleOf(world.lessonId)).resolves.toStrictEqual({ title: TITLE });
  });

  it("refuses a signature for changes that aren't what the person read", async () => {
    const { batchId, key, organizationId, world } = await waitingBatch();
    const signed = await signBrandChanges({ batchId, key, organizationId });

    await db
      .update(tables.contentFixes)
      .set({ effects: [{}] })
      .where(eq(tables.contentFixes.batchId, batchId));

    await expect(approveBrandChanges(signed)).resolves.toStrictEqual({ status: "changed" });
    await expect(titleOf(world.lessonId)).resolves.not.toStrictEqual({ title: TITLE });
  });

  it("refuses a challenge made for another company, for a person in both", async () => {
    const [first, second] = [await waitingBatch(), await companyWorld()];

    await db
      .insert(tables.members)
      .values({
        organizationId: second.organizationId,
        role: "owner",
        userId: first.world.owner.id,
      });

    const theirs = await proposedByAi({ ...second, owner: first.world.owner });
    const signed = await signBrandChanges(first);

    await expect(
      approveBrandChanges({
        ...signed,
        batchId: theirs,
        fixIds: signed.fixIds,
        organizationId: second.organizationId,
      }),
    ).resolves.toStrictEqual({ status: "changed" });

    await expect(
      approveBrandChanges({ ...signed, organizationId: second.organizationId }),
    ).resolves.toStrictEqual({ status: "changed" });

    await expect(titleOf(second.lessonId)).resolves.not.toStrictEqual({ title: TITLE });
  });

  it("stops when the person loses their role before approving or before finishing", async () => {
    const { batchId, key, organizationId, world } = await waitingBatch();
    const signed = await signBrandChanges({ batchId, key, organizationId });
    const own = { organizationId, userId: world.owner.id } satisfies Filter<"members">;

    await db.update(tables.members).set({ role: "member" }).where(matching.members(own));

    await expect(approveBrandChanges(signed)).resolves.toStrictEqual({ status: "forbidden" });

    await db
      .update(tables.contentFixes)
      .set({ deciderId: world.owner.id, status: "approved" })
      .where(eq(tables.contentFixes.batchId, batchId));

    await expect(resumeBrandChanges({ batchId, organizationId })).resolves.toStrictEqual({
      status: "forbidden",
    });

    await db.delete(tables.members).where(matching.members(own));

    await expect(resumeBrandChanges({ batchId, organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(titleOf(world.lessonId)).resolves.not.toStrictEqual({ title: TITLE });
  });

  it("finishes after a crash between approving and applying, with no new passkey", async () => {
    const { batchId, key, organizationId, world } = await waitingBatch();
    const signed = await signBrandChanges({ batchId, key, organizationId });

    const crash = vi
      .spyOn(applying, "applyApprovedFix")
      .mockRejectedValueOnce(new Error("The server stopped"));

    await expect(approveBrandChanges(signed)).resolves.toMatchObject({
      fixes: [{ status: "approved" }],
    });

    crash.mockRestore();

    await expect(resumeBrandChanges({ batchId, organizationId })).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
    });

    await expect(titleOf(world.lessonId)).resolves.toStrictEqual({ title: TITLE });
  });

  it("ends stale when a person edited the same thing since", async () => {
    const { batchId, key, organizationId, world } = await waitingBatch();
    await publishBrandChanges({ input: rename(world, "Paid by Friday"), organizationId });
    const signed = await signBrandChanges({ batchId, key, organizationId });

    await expect(approveBrandChanges(signed)).resolves.toMatchObject({
      fixes: [{ status: "stale" }],
    });

    await expect(titleOf(world.lessonId)).resolves.toStrictEqual({ title: "Paid by Friday" });
  });

  it("finishes one the server couldn't write, and never blames someone else's edit", async () => {
    const world = await companyWorld();
    const { organizationId } = world;
    const before = await titleOf(world.lessonId);
    await signInAs(world.owner);

    const edit = await publishBrandChanges({ input: rename(world), organizationId });
    const batchId = "batchId" in edit ? edit.batchId : "";

    const crash = vi
      .spyOn(applying, "applyFixesTogether")
      .mockRejectedValueOnce(new Error("The server stopped"));

    const undo = toPublishAnswer(await undoBrandChanges({ input: { batchId }, organizationId }));
    crash.mockRestore();

    expect(undo.status).toBe("finishing");

    const undoId = "batchId" in undo ? undo.batchId : "";
    const finished = await publishPreparedChanges({ batchId: undoId, organizationId });

    expect(toPublishAnswer(finished).status).toBe("published");
    await expect(titleOf(world.lessonId)).resolves.toStrictEqual(before);
  });
});

describe(undoBrandChanges, () => {
  it("never undoes an edit made since", async () => {
    const world = await companyWorld();
    const { organizationId } = world;
    await signInAs(world.owner);

    const first = await publishBrandChanges({ input: rename(world), organizationId });
    await publishBrandChanges({ input: rename(world, "Paid by Friday"), organizationId });
    const batchId = "batchId" in first ? first.batchId : "";

    await expect(undoBrandChanges({ input: { batchId }, organizationId })).resolves.toMatchObject({
      fixes: [{ status: "stale" }],
    });

    await expect(titleOf(world.lessonId)).resolves.toStrictEqual({ title: "Paid by Friday" });
  });
});

async function removed(world: CompanyWorld, change: object) {
  const { organizationId } = world;
  await signInAs(world.owner);
  const input = { fixes: [{ changes: [change] }] };
  const published = await publishBrandChanges({ input, organizationId });
  const batchId = "batchId" in published ? published.batchId : "";
  return () => undoBrandChanges({ input: { batchId }, organizationId });
}

describe("undoing the removal of what a place holds one of", () => {
  it("waits for a new map being drawn, then puts the old one in its place", async () => {
    const world = await companyWorld();
    const { id, ...map } = world.chapterMap;
    const undo = await removed(world, { id, model: "ChapterMindMap", remove: true });
    const { chapterId } = map;

    await db.insert(tables.chapterMindMaps).values({ ...map, status: "running" });

    await expect(undo()).resolves.not.toMatchObject({ fixes: [{ status: "applied" }] });

    await db
      .update(tables.chapterMindMaps)
      .set({ status: "completed" })
      .where(eq(tables.chapterMindMaps.chapterId, chapterId));

    await expect(undo()).resolves.toMatchObject({ fixes: [{ status: "applied" }] });

    await expect(
      db.query.chapterMindMaps.findMany({ columns: { id: true }, where: { chapterId } }),
    ).resolves.toStrictEqual([{ id }]);
  });

  it("puts the company's private picture back in a team's lesson", async () => {
    const world = await companyWorld();
    const { lessonId, organizationId, screens } = world;
    const step = foundRow(await db.query.steps.findFirst({ where: { id: screens.worked.id } }));
    const mediaAssetId = step.mediaAssetId ?? "";
    const team = { organizationId, visibility: "private" as const };

    await db.update(tables.mediaAssets).set(team).where(eq(tables.mediaAssets.id, mediaAssetId));
    await db.update(tables.lessons).set(team).where(eq(tables.lessons.id, lessonId));

    const undo = await removed(world, { detachPicture: true, id: step.id, model: "Step" });

    await expect(undo()).resolves.toMatchObject({ fixes: [{ status: "applied" }] });

    await expect(
      db.query.steps.findFirst({ where: { id: step.id } }).then(foundRow),
    ).resolves.toMatchObject({ mediaAssetId });
  });
});

describe("between companies", () => {
  it("hides another company's batch from every decision, even with its real ids", async () => {
    const [{ batchId }, mine] = [await waitingBatch(), await companyWorld()];
    const { organizationId } = mine;
    await signInWithPasskey(mine.owner);
    const fix = foundRow(await db.query.contentFixes.findFirst({ where: { batchId } }));

    const answers = await Promise.all([
      getBrandChangeReview({ batchId }),
      rejectBrandChanges({ batchId, organizationId }),
      withdrawBrandChanges({ batchId, organizationId }),
      publishPreparedChanges({ batchId, organizationId }),
      undoBrandChanges({ input: { fixId: fix.id }, organizationId }),
    ]);

    expect(answers.map((answer) => answer.status)).toStrictEqual(answers.map(() => "notFound"));

    await expect(
      approveBrandChanges({ batchId, fixIds: [fix.id], organizationId, reviewed: "" }),
    ).resolves.toStrictEqual({ status: "changed" });

    await expect(
      db.query.contentFixes.findFirst({ where: { id: fix.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "proposed" });
  });

  it("keeps staff's approvals and a company's apart", async () => {
    const { batchId, world } = await waitingBatch();
    await db.update(tables.users).set({ role: "admin" }).where(eq(tables.users.id, world.owner.id));
    const fixes = await db.query.contentFixes.findMany({ where: { batchId } });

    await expect(
      getContentFixApprovalOptions({ batchId, fixIds: fixes.map((fix) => fix.id) }),
    ).resolves.toStrictEqual({ status: "changed" });
  });

  it("answers nothing about a company to anyone outside it", async () => {
    const [world, stranger] = await Promise.all([companyWorld(), companyWorld()]);
    const { organizationId } = world;
    await signInAs(stranger.owner);
    const input = { ...rename(world), broken: true };

    await expect(proposeBrandChanges({ input, organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      proposeBrandChanges({ input, organizationId: randomUUID() }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(publishBrandChanges({ input, organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});

describe(proposeBrandChanges, () => {
  it("answers a repeated request with the batch it already made", async () => {
    const world = await companyWorld();
    const { organizationId } = world;
    await signInAs(world.owner);
    const input = { ...rename(world), requestKey: "rename-1" };

    const [first, second] = await Promise.all([
      proposeBrandChanges({ input, organizationId }),
      proposeBrandChanges({ input, organizationId }),
    ]);

    expect(first).toMatchObject({ status: "proposed" });
    expect(second).toStrictEqual(first);

    await expect(
      db.$count(tables.contentFixes, eq(tables.contentFixes.organizationId, organizationId)),
    ).resolves.toBe(1);
  });

  it("lets a member change content by hand but not approve, reject or change the team", async () => {
    const world = await companyWorld();
    const { organizationId } = world;
    const batchId = await proposedByAi(world);
    const { user } = await brandMemberFixture({ organizationId, role: "member" });
    await signInWithPasskey(user);

    await expect(rejectBrandChanges({ batchId, organizationId })).resolves.toStrictEqual({
      status: "forbidden",
    });

    await expect(
      approveBrandChanges({ batchId, fixIds: [randomUUID()], organizationId, reviewed: "" }),
    ).resolves.toStrictEqual({ status: "forbidden" });

    await expect(
      publishBrandChanges({
        input: { fixes: [{ changes: [companyChange("Product set", world)] }] },
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    await expect(
      db.$count(
        tables.contentFixes,
        matching.contentFixes({ organizationId, proposerClientId: DASHBOARD_CLIENT }),
      ),
    ).resolves.toBe(1);
  });

  it("needs a subscription, but never to read what happened", async () => {
    const { batchId, organizationId, world } = await waitingBatch();

    await db
      .update(tables.subscriptions)
      .set({ status: "canceled" })
      .where(eq(tables.subscriptions.referenceId, organizationId));

    await expect(
      publishBrandChanges({ input: rename(world), organizationId }),
    ).resolves.toStrictEqual({ status: "subscriptionNeeded" });

    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({ status: "ready" });
  });
});
