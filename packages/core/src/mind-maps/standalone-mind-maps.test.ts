import { randomUUID } from "node:crypto";
import { get } from "@vercel/blob";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { generateMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-image";
import { readMindMapRequest } from "@zoonk/ai/tasks/mind-maps/mind-map-request";
import { type MindMapRequestReading } from "@zoonk/ai/tasks/mind-maps/mind-map-request-schema";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { prisma } from "@zoonk/db";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getPrivateImageFolder } from "@zoonk/utils/user-blobs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { serveStoredFile, storeBlobUploads } from "../_test-utils/blob-uploads";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { readOwnFile } from "../files/read-own-file";
import { drawTestImage } from "../library/media/_test-utils/image-mocks";
import { deleteOwnMindMap, shareOwnMindMap, stopSharingOwnMindMap } from "./change-own-mind-maps";
import { getOwnMindMap, listOwnMindMaps } from "./own-mind-maps";
import { getSharedMindMap, readSharedMindMapImage } from "./public-mind-maps";
import { requestMindMap } from "./request-mind-map";
import {
  type MindMapAnalytics,
  admitMindMapRequest,
  checkStandaloneMindMapImage,
  drawStandaloneMindMap,
  finishStandaloneMindMap,
  loadMindMapRequest,
  matchMindMapRequest,
  readMindMapRequestFor,
  showStandaloneMindMap,
  writeStandaloneMindMapStructure,
} from "./standalone-map-generation";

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
  await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } });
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
  const row = await prisma.learnerMindMap.findUniqueOrThrow({ where: { id: made.mindMap.id } });

  await prisma.source.update({
    data: { extractedText: "Leaves make sugar from light." },
    where: { id: made.source.id },
  });

  await drawRun(row.mindMapId ?? "");
  return { ...made, mindMapId: row.mindMapId ?? "" };
}

function countUsage({ kind, userId }: { kind: "assist" | "mindMap"; userId: string }) {
  return prisma.usageRecord.count({ where: { kind, userId } });
}

describe("standalone mind maps", () => {
  beforeEach(async () => {
    const image = new Uint8Array(await drawTestImage());

    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(generateMindMapStructure).mockResolvedValue({
      data: structure,
      provenance,
      systemPrompt: "",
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

    await expect(prisma.learnerMindMap.count({ where: { userId: user.id } })).resolves.toBe(1);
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
      prisma.mindMap.findUniqueOrThrow({ where: { id: mindMapId } }),
      prisma.followUp.findMany({ where: { userId: user.id } }),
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

    expect(
      admitted.map((admission) => admission.status === "linked" && admission.draw).toSorted(),
    ).toStrictEqual([false, true]);

    await expect(prisma.mindMap.count({ where: { title } })).resolves.toBe(1);

    const drawings = await prisma.usageRecord.count({
      where: { kind: "mindMap", userId: { in: [first.id, second.id] } },
    });

    expect(drawings).toBe(1);
  });

  it("opens a map already made for free after a guest's last drawing, and offers near maps when none fits", async () => {
    const title = `Volcanoes ${randomUUID().slice(0, 8)}`;
    readAs(topicReading(title));

    await signedIn();
    const made = await runRequest((await submit("volcanoes")).id);
    await drawRun(made.status === "linked" ? made.mindMapId : "");

    const guest = await asGuest();
    await usageRecordsFixture({ count: 1, kind: "mindMap", userId: guest.id });

    const reused = await runRequest((await submit("how volcanoes erupt")).id);
    expect(reused).toMatchObject({ draw: false, status: "linked" });
    await expect(countUsage({ kind: "mindMap", userId: guest.id })).resolves.toBe(1);

    const existing = await prisma.mindMap.findFirstOrThrow({ where: { title } });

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

  it("keeps a private map, its picture and its title out of every other account's reach", async () => {
    const { mindMap, mindMapId, user } = await drawnPrivateMap();
    const map = await prisma.mindMap.findUniqueOrThrow({ where: { id: mindMapId } });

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

    const theirs = await prisma.learnerMindMap.findUniqueOrThrow({ where: { id: asked.id } });
    expect(theirs.mindMapId).not.toBe(mindMapId);
    expect(theirs.userId).toBe(other.id);
  });

  it("stops a shared link's map, picture and thumbnail the moment sharing stops", async () => {
    const { mindMap } = await drawnPrivateMap();

    const shared = await shareOwnMindMap(mindMap.id);
    const code = shared.status === "ready" ? (shared.shareCode ?? "") : "";

    vi.mocked(get).mockImplementation(
      async (pathname) =>
        ({
          blob: { contentType: "image/webp", etag: `etag-${String(pathname)}` },
          stream: new Response("picture").body,
        }) as unknown as Awaited<ReturnType<typeof get>>,
    );

    await expect(getSharedMindMap(code)).resolves.toMatchObject({ status: "ready" });

    for (const size of ["full", "thumbnail"] as const) {
      await expect(
        readSharedMindMapImage({ code, ifNoneMatch: null, size }),
      ).resolves.toMatchObject({ status: "ready" });
    }

    await expect(stopSharingOwnMindMap(mindMap.id)).resolves.toStrictEqual({ status: "ready" });

    await expect(getSharedMindMap(code)).resolves.toStrictEqual({ status: "notFound" });

    for (const size of ["full", "thumbnail"] as const) {
      await expect(
        readSharedMindMapImage({ code, ifNoneMatch: null, size }),
      ).resolves.toStrictEqual({ status: "notFound" });
    }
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
    await expect(prisma.goal.count({ where: { userId: user.id } })).resolves.toBe(0);

    const shared = await shareOwnMindMap(oldest?.id ?? "");
    const code = shared.status === "ready" ? (shared.shareCode ?? "") : "";

    await expect(deleteOwnMindMap(oldest?.id ?? "")).resolves.toStrictEqual({ status: "ready" });

    await expect(getSharedMindMap(code)).resolves.toStrictEqual({ status: "notFound" });
    await expect(getOwnMindMap(newest?.id ?? "")).resolves.toMatchObject({ status: "ready" });

    await expect(
      prisma.learnerSource.count({ where: { sourceId: source.id, userId: user.id } }),
    ).resolves.toBe(1);

    await expect(prisma.mindMap.count({ where: { ownerId: user.id } })).resolves.toBe(1);
  });
});
