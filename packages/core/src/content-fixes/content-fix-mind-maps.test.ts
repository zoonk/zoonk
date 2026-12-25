import { randomUUID } from "node:crypto";
import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { generateMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-image";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { db, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { normalizeString } from "@zoonk/utils/string";
import { API_URL } from "@zoonk/utils/url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { serveStoredFile, storeBlobUploads } from "../_test-utils/blob-uploads";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { drawTestImage } from "../library/media/_test-utils/image-mocks";
import { getPublicMindMap } from "../mind-maps/public-mind-maps";
import {
  checkStandaloneMindMapImage,
  claimStandaloneMindMapRedraw,
  drawStandaloneMindMap,
  finishStandaloneMindMap,
  listOwedStandaloneMindMapRedraws,
  showStandaloneMindMap,
} from "../mind-maps/standalone-map-generation";
import {
  approve,
  proposeFix,
  revertFix,
  signInApprover,
  signInProposer,
} from "./_test-utils/content-fix-steps";
import { proposeContentFix } from "./propose-content-fix";

const structure: MindMapStructure = {
  branches: ["Light", "Chlorophyll", "Sugar"].map((title) => ({
    drawing: "a leaf",
    explanation: `${title} in one sentence.`,
    points: [`A point on ${title}`],
    title,
  })),
  centralIdea: "Plants turn light into food.",
  comparison: null,
  summary: "Leaves make sugar from light, water and air.",
  title: "Photosynthesis",
};

const corrected = { ...structure, centralIdea: "Plants turn light, water and air into sugar." };

const provenance = {
  generatedAt: "2026-12-10T12:00:00.000Z",
  latencyMs: 1000,
  model: "openai/gpt-image-2.5-flare",
  promptVersion: "test",
  provider: "openai",
  requestedModel: "openai/gpt-image-2.5-flare",
  runId: "test-run",
  usage: {},
};

async function drawnMap({ ownerId }: { ownerId?: string } = {}) {
  const title = `Photosynthesis ${randomUUID().slice(0, 8)}`;
  const key = normalizeString(title);

  return db
    .insert(tables.mindMaps)
    .values({
      generatedAt: new Date(),
      identityKey: ownerId ? `${ownerId}:${key}` : key,
      imageCheckedAt: new Date(),
      imageHeight: 900,
      imageModel: "openai/gpt-image-2.5-flare",
      imageUrl: `https://blob.test/${randomUUID()}.webp`,
      imageWidth: 1600,
      language: "en",
      normalizedTitle: key,
      ownerId: ownerId ?? null,
      scope: `${title}, for school`,
      slug: ownerId ? null : `photosynthesis-${randomUUID().slice(0, 8)}`,
      status: "completed",
      structure,
      thumbnailUrl: `https://blob.test/${randomUUID()}-thumb.webp`,
      title,
      visibility: ownerId ? "private" : "public",
    })
    .returning()
    .then(foundRow);
}

async function applyFix(changes: object[]) {
  await signInProposer();
  const fix = await proposeFix({ changes, reason: "Correct the topic map." });
  const approver = await signInApprover();
  const decided = await approve({ fixId: fix.id, key: approver.key });
  return { decided: "fix" in decided ? decided.fix?.status : decided.status, fix };
}

function runsAlive(...live: string[]) {
  return async (runId: string) => live.includes(runId);
}

/** Draws, shows, checks and finishes the picture as the redraw run does once it claimed the map. */
async function redraw(mindMapId: string, runId: string) {
  const analytics = { distinctId: "test", runId };
  const drawn = await drawStandaloneMindMap({ analytics, mindMapId });
  await showStandaloneMindMap({ drawn, mindMapId, runId });
  await checkStandaloneMindMapImage({ analytics, mindMapId });
  await finishStandaloneMindMap({ mindMapId, runId });
}

describe("topic mind map fixes", () => {
  beforeEach(async () => {
    const image = new Uint8Array(await drawTestImage());

    vi.mocked(generateMindMapImage).mockResolvedValue({
      data: { image, mediaType: "image/webp" },
      prompt: "",
      provenance,
    });

    vi.mocked(checkMindMapImage).mockResolvedValue({
      data: { missing: [], passed: true, problems: [], transcript: [], unknown: [] },
      provenance,
    });

    storeBlobUploads();
    serveStoredFile({ data: image, mediaType: "image/webp" });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("applies a public map's new title and outline at once and owes one redraw of its picture", async () => {
    const map = await drawnMap();
    const flush = runDeferredWork();
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 202 }));
    vi.stubEnv("APP_FOLLOW_UP_SECRET", "test-secret");
    vi.stubGlobal("fetch", fetch);

    const title = `Photosynthesis in plants ${randomUUID().slice(0, 8)}`;

    const { decided, fix } = await applyFix([
      { id: map.id, model: "MindMap", set: { structure: corrected, title } },
    ]);

    await flush();
    const started = fetch.mock.calls.map(([url, init]) => [url, init?.body]);
    serveStoredFile({ data: new Uint8Array(await drawTestImage()), mediaType: "image/webp" });

    const [row, page, owed] = await Promise.all([
      db.query.mindMaps.findFirst({ where: { id: map.id } }).then(foundRow),
      getPublicMindMap(map.slug ?? ""),
      listOwedStandaloneMindMapRedraws(),
    ]);

    const claims = await Promise.all(
      ["redraw-run", "other-run"].map((runId) =>
        claimStandaloneMindMapRedraw({
          isRunActive: runsAlive("redraw-run", "other-run"),
          mindMapId: map.id,
          runId,
        }),
      ),
    );

    const winner = claims[0] ? "redraw-run" : "other-run";
    await redraw(map.id, winner);

    const [redrawn, owedAfter] = await Promise.all([
      db.query.mindMaps.findFirst({ where: { id: map.id } }).then(foundRow),
      listOwedStandaloneMindMapRedraws(),
    ]);

    expect({
      claims: claims.filter(Boolean).length,
      decided,
      effects: fix.effects,
      owed: owed.filter((id) => id === map.id).length,
      owedAfter: owedAfter.includes(map.id),
      page,
      redrawn: {
        imageCheckedAt: redrawn.imageCheckedAt !== null,
        imageUrl: redrawn.imageUrl !== null && redrawn.imageUrl !== map.imageUrl,
        redrawOwedAt: redrawn.redrawOwedAt,
        status: redrawn.status,
      },
      row: {
        identityKey: row.identityKey,
        imageUrl: row.imageUrl,
        redrawOwedAt: row.redrawOwedAt !== null,
        slug: row.slug,
        status: row.status,
        structure: row.structure,
        title: row.title,
      },
      started,
    }).toStrictEqual({
      claims: 1,
      decided: "applied",
      effects: [{ kind: "mindMapRedrawOwed", mindMapId: map.id }],
      owed: 1,
      owedAfter: false,
      page: {
        mindMap: expect.objectContaining({
          image: null,
          outline: expect.objectContaining({ centralIdea: corrected.centralIdea }),
          status: "ready",
          title,
        }),
        status: "ready",
      },
      redrawn: { imageCheckedAt: true, imageUrl: true, redrawOwedAt: null, status: "completed" },
      row: {
        identityKey: normalizeString(title),
        imageUrl: null,
        redrawOwedAt: true,
        slug: map.slug,
        status: "completed",
        structure: corrected,
        title,
      },
      started: [[`${API_URL}/internal/follow-ups`, JSON.stringify({ mindMapId: map.id })]],
    });
  });

  it("refuses a private map, which belongs to one learner", async () => {
    const owner = await userFixture();
    const map = await drawnMap({ ownerId: owner.id });
    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [{ id: map.id, model: "MindMap", set: { title: "Someone else's title" } }],
        reason: "Private",
      }),
    ).resolves.toMatchObject({ status: "invalid" });
  });

  it("keeps the picture for a new title alone, and refuses a title another public map holds", async () => {
    const [map, other] = await Promise.all([drawnMap(), drawnMap()]);
    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [{ id: map.id, model: "MindMap", set: { title: other.title.toUpperCase() } }],
        reason: "Taken title",
      }),
    ).resolves.toMatchObject({ status: "invalid" });

    const { decided, fix } = await applyFix([
      { id: map.id, model: "MindMap", set: { title: `${map.title} basics` } },
    ]);

    await expect(
      db.query.mindMaps.findFirst({ where: { id: map.id } }).then(foundRow),
    ).resolves.toMatchObject({
      imageCheckedAt: map.imageCheckedAt,
      imageUrl: map.imageUrl,
      redrawOwedAt: null,
      title: `${map.title} basics`,
    });

    expect({ decided, effects: fix.effects }).toStrictEqual({ decided: "applied", effects: [] });
  });

  it("puts the old outline and its checked picture back when an outline fix is reverted, owing no redraw", async () => {
    const map = await drawnMap();

    const { fix } = await applyFix([
      { id: map.id, model: "MindMap", set: { structure: corrected } },
    ]);

    await signInProposer();
    const revert = await revertFix({ fixId: fix.id, reason: "Put it back." });

    if (revert.status !== "proposed") {
      throw new Error(`Expected a revert, got ${revert.status}`);
    }

    const approver = await signInApprover();
    await approve({ fixId: revert.fix.id, key: approver.key });

    const [row, page, owed] = await Promise.all([
      db.query.mindMaps.findFirst({ where: { id: map.id } }).then(foundRow),
      getPublicMindMap(map.slug ?? ""),
      listOwedStandaloneMindMapRedraws(),
    ]);

    expect({
      effects: revert.fix.effects,
      image: page.status === "ready" ? page.mindMap.image : null,
      owed: owed.includes(map.id),
      row: { imageUrl: row.imageUrl, redrawOwedAt: row.redrawOwedAt, structure: row.structure },
    }).toStrictEqual({
      effects: [],
      image: expect.objectContaining({ height: map.imageHeight, width: map.imageWidth }),
      owed: false,
      row: { imageUrl: map.imageUrl, redrawOwedAt: null, structure },
    });
  });
});
