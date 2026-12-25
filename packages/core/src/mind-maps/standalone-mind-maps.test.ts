import { randomUUID } from "node:crypto";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { generateMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-image";
import { readMindMapRequest } from "@zoonk/ai/tasks/mind-maps/mind-map-request";
import { type MindMapRequestReading } from "@zoonk/ai/tasks/mind-maps/mind-map-request-schema";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getPrivateImageFolder } from "@zoonk/utils/user-blobs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { serveStoredFile, storeBlobUploads } from "../_test-utils/blob-uploads";
import { mergeIntoSharedCopy, uploadWithSharedCopyFixture } from "../_test-utils/merged-upload";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { readOwnFile } from "../files/read-own-file";
import { getMindMapIdentityKey } from "../library/identity/kinds/mind-map-identity";
import { drawTestImage } from "../library/media/_test-utils/image-mocks";
import {
  deleteOwnMindMap,
  savePublicMindMap,
  shareOwnMindMap,
  stopSharingOwnMindMap,
} from "./change-own-mind-maps";
import { type MindMapRequestInput } from "./own-map-contract";
import { getOwnMindMap, listOwnMindMaps } from "./own-mind-maps";
import { getSharedMindMap } from "./public-mind-maps";
import { requestMindMap, retryMindMap } from "./request-mind-map";
import { admitMindMapRequest } from "./standalone-map-admission";
import {
  type MindMapAnalytics,
  checkStandaloneMindMapImage,
  drawStandaloneMindMap,
  finishStandaloneMindMap,
  showStandaloneMindMap,
  writeStandaloneMindMapStructure,
} from "./standalone-map-generation";
import {
  loadMindMapRequest,
  matchMindMapRequest,
  readMindMapRequestFor,
} from "./standalone-map-requests";

/** Words only the learner typed: none may reach anything shared. */
const SENTINEL = "Zxqvlemon";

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

const provenance = {
  generatedAt: "2026-12-10T12:00:00.000Z",
  latencyMs: 1000,
  model: "anthropic/claude-haiku-5.5",
  promptVersion: "test",
  provider: "anthropic",
  requestedModel: "anthropic/claude-haiku-5.5",
  runId: "test-run",
  usage: {},
};

function topicReading(title: string): MindMapRequestReading {
  return {
    listable: true,
    scope: "topic",
    scopeLine: `${title}, for school`,
    searchTerms: [title],
    title,
  };
}

function readAs(reading: MindMapRequestReading) {
  vi.mocked(readMindMapRequest).mockResolvedValue({
    data: reading,
    provenance,
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

async function signedIn() {
  const user = await userFixture();
  mockSession(user.id);
  return user;
}

async function asGuest() {
  const guest = await userFixture();
  await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));
  mockGuestSession(guest.id);
  return guest;
}

function analytics(runId = randomUUID()): MindMapAnalytics {
  return { distinctId: "test", runId };
}

async function submit(words: string, clientKey = randomUUID()) {
  const result = await requestMindMap({ clientKey, language: "en", words });

  if (result.status !== "ready") {
    throw new Error(`The request wasn't admitted: ${result.status}`);
  }

  return result.mindMap;
}

/** Reads, matches and admits a submitted request as its run does, short of drawing. */
async function runRequest(learnerMapId: string) {
  const request = await loadMindMapRequest(learnerMapId);

  if (!request) {
    throw new Error("The request is missing.");
  }

  const reading = await readMindMapRequestFor({ analytics: analytics(), request });
  const match = await matchMindMapRequest({ analytics: analytics(), language: "en", reading });

  if (reading.scope === "personal") {
    return admitMindMapRequest({ request, target: { kind: "private", reading } });
  }

  return admitMindMapRequest({
    request,
    target:
      match.kind === "map"
        ? { kind: "existing", mindMapId: match.id }
        : { kind: "public", nearMapIds: match.kind === "none" ? match.nearMapIds : [], reading },
  });
}

async function submitAndRun(words: string) {
  const requested = await submit(words);
  return runRequest(requested.id);
}

/** Writes, draws, checks and finishes a map as its drawing run does. */
async function drawRun(mindMapId: string) {
  const run = analytics();

  await writeStandaloneMindMapStructure({ analytics: run, mindMapId });
  const drawn = await drawStandaloneMindMap({ analytics: run, mindMapId });
  await showStandaloneMindMap({ drawn, mindMapId, runId: run.runId });
  await checkStandaloneMindMapImage({ analytics: run, mindMapId });
  await finishStandaloneMindMap({ mindMapId, runId: run.runId });
}

async function privateMaterialMap(words: string) {
  const user = await signedIn();
  const source = await sourceFixture({ kind: "upload", ownerId: user.id, visibility: "private" });
  await learnerSourceFixture({ sourceId: source.id, userId: user.id });

  const result = await requestMindMap({
    clientKey: randomUUID(),
    language: "en",
    sourceIds: [source.id],
    words,
  });

  if (result.status !== "ready") {
    throw new Error(`The material map wasn't admitted: ${result.status}`);
  }

  return { mindMap: result.mindMap, source, user };
}

async function drawnPrivateMap() {
  const made = await privateMaterialMap("Explain this page");

  const row = foundRow(
    await db.query.learnerMindMaps.findFirst({ where: { id: made.mindMap.id } }),
  );

  await db
    .update(tables.sources)
    .set({ extractedText: "Leaves make sugar from light." })
    .where(eq(tables.sources.id, made.source.id));

  await drawRun(row.mindMapId ?? "");
  return { ...made, mindMapId: row.mindMapId ?? "" };
}

function countUsage({ kind, userId }: { kind: "assist" | "mindMap"; userId: string }) {
  return db.$count(tables.usageRecords, matching.usageRecords({ kind, userId }));
}

describe("standalone mind maps", () => {
  beforeEach(async () => {
    const image = new Uint8Array(await drawTestImage());

    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(generateMindMapStructure).mockResolvedValue({
      data: structure,
      provenance,
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    vi.mocked(generateMindMapImage).mockResolvedValue({
      data: { image, mediaType: "image/webp" },
      prompt: "",
      provenance: { ...provenance, model: "openai/gpt-image-2.5-flare" },
    });

    vi.mocked(checkMindMapImage).mockResolvedValue({
      data: { missing: [], passed: true, problems: [], transcript: [], unknown: [] },
      provenance,
    });

    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
    storeBlobUploads();
    serveStoredFile({ data: image, mediaType: "image/webp" });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("makes one request for a submit sent twice at once, and refuses its key with other words", async () => {
    const user = await signedIn();
    const clientKey = randomUUID();
    const send = (words: string) => requestMindMap({ clientKey, language: "en", words });

    const [first, second] = await Promise.all([send("Photosynthesis"), send("Photosynthesis")]);

    expect(first).toMatchObject({ mindMap: { status: "reading" }, status: "ready" });
    expect(second).toStrictEqual(first);

    await expect(
      db.$count(tables.learnerMindMaps, eq(tables.learnerMindMaps.userId, user.id)),
    ).resolves.toBe(1);

    await expect(countUsage({ kind: "assist", userId: user.id })).resolves.toBe(1);
    await expect(send("Cell division")).resolves.toStrictEqual({ status: "conflict" });
  });

  it("writes a shared topic map from its title alone: the learner's words reach no public row, prompt, slug or follow-up", async () => {
    const user = await signedIn();
    const title = `Photosynthesis ${randomUUID().slice(0, 8)}`;
    readAs(topicReading(title));

    const words = `photosynthesis for my daughter ${SENTINEL} at Rua Augusta 12`;
    const requested = await submit(words);
    const admitted = await runRequest(requested.id);

    expect(admitted).toMatchObject({ draw: true, status: "linked" });

    const mindMapId = admitted.status === "linked" ? admitted.mindMapId : "";
    await drawRun(mindMapId);

    const [map, followUps] = await Promise.all([
      db.query.mindMaps.findFirst({ where: { id: mindMapId } }).then(foundRow),
      db.query.followUps.findMany({ where: { userId: user.id } }),
    ]);

    expect(map).toMatchObject({ ownerId: null, status: "completed", title, visibility: "public" });

    const shared = JSON.stringify([
      map,
      followUps,
      vi.mocked(decideLibraryIdentity).mock.calls,
      vi.mocked(generateMindMapStructure).mock.calls,
      vi.mocked(generateMindMapImage).mock.calls,
    ]);

    expect(shared).not.toContain(SENTINEL);

    await expect(getOwnMindMap(requested.id)).resolves.toMatchObject({
      mindMap: { slug: map.slug, status: "ready", visibility: "public", words },
    });
  });

  it("draws one map when two learners ask for one topic at once, and the second joins it free", async () => {
    const title = `Cell division ${randomUUID().slice(0, 8)}`;
    readAs(topicReading(title));

    const first = await signedIn();
    const firstRequest = await submit("cell division");
    const second = await signedIn();
    const secondRequest = await submit("how cells divide");

    const admitted = await Promise.all([runRequest(firstRequest.id), runRequest(secondRequest.id)]);

    const draws = admitted.map((admission) => admission.status === "linked" && admission.draw);

    expect(draws.filter(Boolean)).toHaveLength(1);

    await expect(db.$count(tables.mindMaps, eq(tables.mindMaps.title, title))).resolves.toBe(1);

    const drawings = await db.$count(
      tables.usageRecords,
      matching.usageRecords({ kind: "mindMap", userId: { in: [first.id, second.id] } }),
    );

    expect(drawings).toBe(1);
  });

  it("opens a map already made for free after a guest's last drawing, and offers near maps when none fits", async () => {
    const title = `Volcanoes ${randomUUID().slice(0, 8)}`;
    readAs(topicReading(title));

    await signedIn();
    const first = await submit("volcanoes");
    const made = await runRequest(first.id);
    await drawRun(made.status === "linked" ? made.mindMapId : "");

    const guest = await asGuest();
    await usageRecordsFixture({ count: 1, kind: "mindMap", userId: guest.id });

    const again = await submit("how volcanoes erupt");
    const reused = await runRequest(again.id);

    expect(reused).toMatchObject({ draw: false, status: "linked" });
    await expect(countUsage({ kind: "mindMap", userId: guest.id })).resolves.toBe(1);

    const existing = foundRow(await db.query.mindMaps.findFirst({ where: { title } }));

    vi.mocked(decideLibraryIdentity).mockResolvedValue({
      match: null,
      verdicts: [{ id: existing.id, model: "test", probability: 0.4 }],
    });

    readAs({ ...topicReading(`Earthquakes ${randomUUID().slice(0, 8)}`), searchTerms: [title] });
    const notDrawn = await submit("earthquakes");

    await expect(runRequest(notDrawn.id)).resolves.toStrictEqual({ status: "notDrawn" });

    await expect(getOwnMindMap(notDrawn.id)).resolves.toMatchObject({
      mindMap: { nearMatches: [{ slug: existing.slug, title }], status: "notDrawn" },
    });

    await expect(countUsage({ kind: "mindMap", userId: guest.id })).resolves.toBe(1);
  });

  it("admits a guest's request for the account they sign in to while its run reads the words", async () => {
    await asGuest();

    const reading: MindMapRequestReading = {
      ...topicReading(`My week ${randomUUID().slice(0, 8)}`),
      scope: "personal",
    };

    readAs(reading);

    const requested = await submit("my study schedule");
    const request = await loadMindMapRequest(requested.id);
    const account = await userFixture();

    if (!request) {
      throw new Error("The request is missing.");
    }

    await db.transaction(async (tx) => {
      await tx
        .update(tables.learnerMindMaps)
        .set({ userId: account.id })
        .where(eq(tables.learnerMindMaps.id, request.id))
        .returning()
        .then(foundRow);

      await tx
        .delete(tables.users)
        .where(eq(tables.users.id, request.userId))
        .returning()
        .then(foundRow);
    });

    await expect(
      admitMindMapRequest({ request, target: { kind: "private", reading } }),
    ).resolves.toMatchObject({ draw: true, status: "linked" });

    const row = foundRow(
      await db.query.learnerMindMaps.findFirst({
        where: { id: requested.id },
        with: { mindMap: true },
      }),
    );

    expect(row.mindMap?.ownerId).toBe(account.id);
    await expect(countUsage({ kind: "mindMap", userId: account.id })).resolves.toBe(1);
  });

  it("draws a new personal map for changed notes under the same title, and reopens one for the same notes", async () => {
    await signedIn();
    readAs({ ...topicReading(`My study schedule ${randomUUID().slice(0, 8)}`), scope: "personal" });

    const first = await submitAndRun("Two hours on Mondays");
    const changed = await submitAndRun("Four hours on weekends");
    const again = await submitAndRun("Two hours on Mondays");

    const firstMapId = first.status === "linked" ? first.mindMapId : "";

    expect(first).toMatchObject({ draw: true, status: "linked" });
    expect(changed).toMatchObject({ draw: true, status: "linked" });
    expect(changed).not.toMatchObject({ mindMapId: firstMapId });
    expect(again).toStrictEqual({ draw: false, mindMapId: firstMapId, status: "linked" });
  });

  it("joins an exact public title that is still drawing without spending a map", async () => {
    const user = await signedIn();
    const title = `Glaciers ${randomUUID().slice(0, 8)}`;
    vi.stubGlobal("zoonkMapRunReader", async () => "quiet");

    await db
      .insert(tables.mindMaps)
      .values({
        identityKey: getMindMapIdentityKey(title),
        language: "en",
        normalizedTitle: getMindMapIdentityKey(title),
        runId: "quiet",
        scope: "",
        status: "running",
        title,
        updatedAt: new Date(Date.now() - 11 * 60_000),
        visibility: "public",
      });

    const requested = await submit(title);

    expect(requested.status).toBe("drawing");
    await expect(countUsage({ kind: "mindMap", userId: user.id })).resolves.toBe(0);
  });

  it("draws again the map an exact title names when its drawing stopped, instead of opening it failed", async () => {
    const user = await signedIn();
    const title = `Glaciers ${randomUUID().slice(0, 8)}`;
    readAs(topicReading(title));

    vi.stubGlobal("zoonkMapRunReader", async () => null);

    const stopped = foundRow(
      await db
        .insert(tables.mindMaps)
        .values({
          identityKey: getMindMapIdentityKey(title),
          language: "en",
          normalizedTitle: getMindMapIdentityKey(title),
          runId: "ended",
          scope: "",
          status: "running",
          title,
          visibility: "public",
        })
        .returning(),
    );

    const requested = await submit(title);

    expect(requested.status).toBe("reading");

    await expect(runRequest(requested.id)).resolves.toStrictEqual({
      draw: true,
      mindMapId: stopped.id,
      status: "linked",
    });

    await expect(countUsage({ kind: "mindMap", userId: user.id })).resolves.toBe(1);
  });

  it("answers a submit sent again with its map after the upload it names was merged into a shared copy", async () => {
    const user = await signedIn();
    const { upload } = await uploadWithSharedCopyFixture(user.id);

    const input: MindMapRequestInput = {
      clientKey: randomUUID(),
      language: "en",
      sourceIds: [upload.id],
      words: "Map the exam dates",
    };

    const first = await requestMindMap(input);
    await mergeIntoSharedCopy(upload);

    expect(first.status).toBe("ready");

    await expect(requestMindMap(input)).resolves.toMatchObject({
      mindMap: { id: first.status === "ready" ? first.mindMap.id : "" },
      status: "ready",
    });
  });

  it("tries a failed map of a file again with that file under the claim it paid, and stops once the file is gone", async () => {
    const user = await signedIn();
    const { shared, upload } = await uploadWithSharedCopyFixture(user.id);

    const first = await requestMindMap({
      clientKey: randomUUID(),
      language: "pt",
      sourceIds: [upload.id],
    });

    const failed = foundRow(
      await db.query.learnerMindMaps.findFirst({
        where: { id: first.status === "ready" ? first.mindMap.id : "" },
      }),
    );

    await db
      .update(tables.mindMaps)
      .set({ status: "failed" })
      .where(eq(tables.mindMaps.id, failed.mindMapId ?? ""));

    await mergeIntoSharedCopy(upload);

    const retried = await retryMindMap({ clientKey: randomUUID(), id: failed.id });

    expect(retried).toMatchObject({ mindMap: { status: "drawing" }, status: "ready" });

    await expect(
      db.query.learnerMindMaps
        .findFirst({ where: { id: retried.status === "ready" ? retried.mindMap.id : "" } })
        .then(foundRow),
    ).resolves.toMatchObject({ mindMapId: failed.mindMapId, sourceIds: [shared.id] });

    await expect(countUsage({ kind: "mindMap", userId: user.id })).resolves.toBe(1);

    await db
      .update(tables.mindMaps)
      .set({ status: "failed" })
      .where(eq(tables.mindMaps.id, failed.mindMapId ?? ""));

    await db.delete(tables.learnerSources).where(eq(tables.learnerSources.userId, user.id));

    await expect(retryMindMap({ clientKey: randomUUID(), id: failed.id })).resolves.toStrictEqual({
      sourceIds: [upload.id],
      status: "materialUnavailable",
    });
  });

  it("keeps a private map, its picture and its title out of every other account's reach", async () => {
    const { mindMap, mindMapId, user } = await drawnPrivateMap();
    const map = foundRow(await db.query.mindMaps.findFirst({ where: { id: mindMapId } }));

    expect(map.imageUrl).toContain(getPrivateImageFolder(user.id));

    await expect(getOwnMindMap(mindMap.id)).resolves.toMatchObject({
      mindMap: { status: "ready", visibility: "private" },
    });

    const other = await signedIn();
    const pathname = new URL(map.imageUrl ?? "").pathname.slice(1);

    await expect(getOwnMindMap(mindMap.id)).resolves.toStrictEqual({ status: "notFound" });
    await expect(listOwnMindMaps()).resolves.toStrictEqual({ mindMaps: [], status: "ready" });

    await expect(readOwnFile({ ifNoneMatch: null, pathname })).resolves.toStrictEqual({
      status: "notFound",
    });

    readAs({ ...topicReading(map.title), scope: "personal" });
    const asked = await submit(map.title);

    expect(asked.status).toBe("reading");

    await runRequest(asked.id);

    const theirs = foundRow(await db.query.learnerMindMaps.findFirst({ where: { id: asked.id } }));

    expect(theirs.mindMapId).not.toBe(mindMapId);
    expect(theirs.userId).toBe(other.id);
  });

  it("stops a shared link the moment sharing stops, and shares it again under a new code", async () => {
    const { mindMap } = await drawnPrivateMap();

    const shareCode = async () => {
      const shared = await shareOwnMindMap(mindMap.id);
      return shared.status === "ready" ? (shared.shareCode ?? "") : "";
    };

    const code = await shareCode();

    await expect(shareCode()).resolves.toBe(code);

    await expect(getSharedMindMap(code)).resolves.toMatchObject({
      mindMap: { image: { height: expect.any(Number) }, status: "ready" },
      status: "ready",
    });

    await expect(stopSharingOwnMindMap(mindMap.id)).resolves.toStrictEqual({ status: "ready" });
    await expect(getSharedMindMap(code)).resolves.toStrictEqual({ status: "notFound" });
    await expect(shareCode()).resolves.not.toBe(code);
  });

  it("deletes one of two maps made from one upload, keeping the upload in the learner's library", async () => {
    const { source, user } = await privateMaterialMap("Map the first half");

    const second = await requestMindMap({
      clientKey: randomUUID(),
      language: "en",
      sourceIds: [source.id],
      words: "Map the second half",
    });

    const maps = await listOwnMindMaps();
    const [newest, oldest] = maps.status === "ready" ? maps.mindMaps : [];

    expect(second.status).toBe("ready");
    expect([newest?.visibility, oldest?.visibility]).toStrictEqual(["private", "private"]);
    await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(0);

    const shared = await shareOwnMindMap(oldest?.id ?? "");
    const code = shared.status === "ready" ? (shared.shareCode ?? "") : "";

    await expect(deleteOwnMindMap(oldest?.id ?? "")).resolves.toStrictEqual({ status: "ready" });

    await expect(getSharedMindMap(code)).resolves.toStrictEqual({ status: "notFound" });
    await expect(getOwnMindMap(newest?.id ?? "")).resolves.toMatchObject({ status: "ready" });

    await expect(
      db.$count(
        tables.learnerSources,
        matching.learnerSources({ sourceId: source.id, userId: user.id }),
      ),
    ).resolves.toBe(1);

    await expect(db.$count(tables.mindMaps, eq(tables.mindMaps.ownerId, user.id))).resolves.toBe(1);
  });

  it("keeps one saved row when the same public map is saved twice at once", async () => {
    const title = `Tides ${randomUUID().slice(0, 8)}`;
    readAs(topicReading(title));

    const user = await signedIn();
    const requested = await submit("tides");
    const made = await runRequest(requested.id);
    await drawRun(made.status === "linked" ? made.mindMapId : "");
    const map = foundRow(await db.query.mindMaps.findFirst({ where: { title } }));

    const saves = await Promise.all([
      savePublicMindMap(map.slug ?? ""),
      savePublicMindMap(map.slug ?? ""),
    ]);

    const ids = saves.map((save) => (save.status === "ready" ? save.mindMap.id : save.status));

    expect(new Set(ids).size).toBe(1);

    await expect(
      db.$count(
        tables.learnerMindMaps,
        matching.learnerMindMaps({ mindMapId: map.id, origin: "saved", userId: user.id }),
      ),
    ).resolves.toBe(1);
  });
});
