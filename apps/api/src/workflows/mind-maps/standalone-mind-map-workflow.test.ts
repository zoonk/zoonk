import { randomUUID } from "node:crypto";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { generateMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-image";
import { readMindMapRequest } from "@zoonk/ai/tasks/mind-maps/mind-map-request";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { uploadImage } from "@zoonk/core/images/upload-image";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getStartMock } from "../_test-utils/start-mock";
import { TEST_IMAGE, imageProvenance } from "../images/_test-utils/image-results";
import { mindMapRequestWorkflow } from "./mind-map-request-workflow";
import { standaloneMindMapWorkflow } from "./standalone-mind-map-workflow";
import { startOwedMindMapRedraws } from "./start-owed-mind-map-redraws";

const structure = {
  branches: ["Magma", "Eruption", "Lava"].map((title) => ({
    drawing: "a volcano",
    explanation: `${title} in one sentence.`,
    points: [`A point on ${title}`],
    title,
  })),
  centralIdea: "Volcanoes release molten rock.",
  comparison: null,
  summary: "Pressure pushes magma up until it erupts.",
  title: "Volcanoes",
};

function check(passed: boolean) {
  return {
    data: {
      missing: [],
      passed,
      problems: passed ? [] : ["words that aren't in the map's text: 'Magam'"],
      transcript: [],
      unknown: passed ? [] : ["magam"],
    },
    provenance: imageProvenance,
  };
}

async function topicRequest(title: string) {
  const user = await userFixture();

  vi.mocked(readMindMapRequest).mockResolvedValue({
    data: { listable: true, scope: "topic", scopeLine: "For school", searchTerms: [], title },
    provenance: imageProvenance,
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });

  return db
    .insert(tables.learnerMindMaps)
    .values({
      clientKey: randomUUID(),
      inputHash: randomUUID(),
      language: "en",
      userId: user.id,
      words: title.toLowerCase(),
    })
    .returning()
    .then(foundRow);
}

const drawnPicture = {
  data: { image: TEST_IMAGE, mediaType: "image/webp" },
  prompt: "",
  provenance: imageProvenance,
};

const slip = { ...check(false), data: { ...check(false).data, passed: true } };

/** A topic's map, written and waiting for its drawing run. */
async function drawnTopicMap(title: string) {
  const request = await topicRequest(title);

  await mindMapRequestWorkflow({ learnerMapId: request.id });
  return db.query.mindMaps.findFirst({ where: { title } }).then(foundRow);
}

/** Answers each check in turn and records the picture the map held while it ran. */
function answerChecks(
  mindMapId: string,
  answers: (Error | Awaited<ReturnType<typeof checkMindMapImage>>)[],
): (string | null)[] {
  const shown: (string | null)[] = [];

  vi.mocked(checkMindMapImage).mockImplementation(async () => {
    const row = foundRow(await db.query.mindMaps.findFirst({ where: { id: mindMapId } }));
    const answer = answers[shown.length];

    shown.push(row.imageUrl);

    if (!answer || answer instanceof Error) {
      throw answer ?? new Error("Unexpected check");
    }

    return answer;
  });

  return shown;
}

function drawingStarts() {
  return getStartMock().mock.calls.filter(([workflow]) => workflow === standaloneMindMapWorkflow);
}

describe(mindMapRequestWorkflow, () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(generateMindMapStructure).mockResolvedValue({
      data: structure,
      provenance: imageProvenance,
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    vi.mocked(generateMindMapImage).mockResolvedValue(drawnPicture);
    vi.mocked(checkMindMapImage).mockResolvedValue(check(true));

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(TEST_IMAGE, { headers: { "content-type": "image/webp" } })),
    );

    vi.mocked(uploadImage).mockImplementation(({ fileName }) =>
      Promise.resolve({ data: `https://blob.test/${fileName}-${randomUUID()}`, error: null }),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("starts one drawing run for two requests of one topic, which finishes the map once its picture passed", async () => {
    const title = `Volcanoes ${randomUUID().slice(0, 8)}`;
    const [first, second] = [await topicRequest(title), await topicRequest(title)];

    await Promise.all([
      mindMapRequestWorkflow({ learnerMapId: first.id }),
      mindMapRequestWorkflow({ learnerMapId: second.id }),
    ]);

    const map = foundRow(await db.query.mindMaps.findFirst({ where: { title } }));

    expect(drawingStarts().map(([, args, options]) => ({ args, options }))).toStrictEqual([
      {
        args: [{ analytics: { distinctId: expect.any(String) }, mindMapId: map.id }],
        options: { hook: { token: `standalone-mind-map:${map.id}` } },
      },
    ]);

    await standaloneMindMapWorkflow({ mindMapId: map.id });

    await expect(
      db.query.mindMaps.findFirst({ where: { id: map.id } }).then(foundRow),
    ).resolves.toMatchObject({
      imageCheckedAt: expect.any(Date),
      imageUrl: expect.any(String),
      status: "completed",
    });

    await expect(
      db.query.learnerMindMaps.findMany({
        columns: { mindMapId: true, origin: true, status: true },
        orderBy: { origin: "asc" },
        where: { id: { in: [first.id, second.id] } },
      }),
    ).resolves.toStrictEqual([
      { mindMapId: map.id, origin: "made", status: "linked" },
      { mindMapId: map.id, origin: "reused", status: "linked" },
    ]);
  });

  it("replaces a picture that has one wrong word with a redraw that has none", async () => {
    const map = await drawnTopicMap(`Glaciers ${randomUUID().slice(0, 8)}`);
    const shown = answerChecks(map.id, [slip, check(true)]);

    await standaloneMindMapWorkflow({ mindMapId: map.id });

    expect(vi.mocked(generateMindMapImage).mock.calls[1]?.[0]).toMatchObject({
      corrections: slip.data.problems,
    });

    const drawn = foundRow(await db.query.mindMaps.findFirst({ where: { id: map.id } }));

    expect(shown[1]).toBe(shown[0]);
    expect(drawn.imageUrl).not.toBe(shown[0]);
    expect(drawn).toMatchObject({ imageCheckedAt: expect.any(Date), status: "completed" });
  });

  it.each([
    { name: "has as many wrong words", second: slip },
    { name: "fails its check", second: check(false) },
    { name: "can't be checked", second: new Error("check failed") },
  ])("keeps a picture that passed when its redraw $name", async ({ second }) => {
    const map = await drawnTopicMap(`Tides ${randomUUID().slice(0, 8)}`);
    const shown = answerChecks(map.id, [slip, second]);

    await standaloneMindMapWorkflow({ mindMapId: map.id });

    expect(generateMindMapImage).toHaveBeenCalledTimes(2);

    await expect(
      db.query.mindMaps.findFirst({ where: { id: map.id } }).then(foundRow),
    ).resolves.toMatchObject({
      imageCheckedAt: expect.any(Date),
      imageUrl: shown[0],
      status: "completed",
    });
  });

  it("keeps a picture that passed when its redraw can't be drawn", async () => {
    const map = await drawnTopicMap(`Dunes ${randomUUID().slice(0, 8)}`);
    const shown = answerChecks(map.id, [slip]);

    vi.mocked(generateMindMapImage)
      .mockResolvedValueOnce(drawnPicture)
      .mockRejectedValueOnce(new Error("draw failed"));

    await standaloneMindMapWorkflow({ mindMapId: map.id });

    await expect(
      db.query.mindMaps.findFirst({ where: { id: map.id } }).then(foundRow),
    ).resolves.toMatchObject({
      imageCheckedAt: expect.any(Date),
      imageUrl: shown[0],
      status: "completed",
    });
  });

  it("keeps the outline and drops a picture whose words fail their check twice", async () => {
    const title = `Glaciers ${randomUUID().slice(0, 8)}`;
    const request = await topicRequest(title);

    await mindMapRequestWorkflow({ learnerMapId: request.id });
    const map = foundRow(await db.query.mindMaps.findFirst({ where: { title } }));

    vi.mocked(checkMindMapImage).mockResolvedValue(check(false));
    await standaloneMindMapWorkflow({ mindMapId: map.id });

    expect(generateMindMapImage).toHaveBeenCalledTimes(2);

    await expect(
      db.query.mindMaps.findFirst({ where: { id: map.id } }).then(foundRow),
    ).resolves.toMatchObject({
      imageCheckedAt: null,
      imageUrl: null,
      status: "completed",
      structure,
    });
  });

  it("fails the map and the run when drawing fails, so asking again draws it free", async () => {
    const title = `Deserts ${randomUUID().slice(0, 8)}`;
    const request = await topicRequest(title);

    await mindMapRequestWorkflow({ learnerMapId: request.id });
    const map = foundRow(await db.query.mindMaps.findFirst({ where: { title } }));

    vi.mocked(generateMindMapImage).mockRejectedValueOnce(new Error("draw failed"));

    await expect(standaloneMindMapWorkflow({ mindMapId: map.id })).rejects.toThrow("draw failed");

    await expect(
      db.query.mindMaps.findFirst({ where: { id: map.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "failed" });
  });

  it("sweeps a fixed outline's owed redraw through the map's own run token", async () => {
    const title = `Rivers ${randomUUID().slice(0, 8)}`;
    const request = await topicRequest(title);
    await mindMapRequestWorkflow({ learnerMapId: request.id });
    const map = foundRow(await db.query.mindMaps.findFirst({ where: { title } }));

    await db
      .update(tables.mindMaps)
      .set({ redrawOwedAt: new Date(), status: "completed", structure })
      .where(eq(tables.mindMaps.id, map.id));

    await startOwedMindMapRedraws();

    expect(getStartMock()).toHaveBeenCalledWith(
      standaloneMindMapWorkflow,
      [{ mindMapId: map.id, redraw: true }],
      { hook: { token: `standalone-mind-map:${map.id}` } },
    );
  });

  it.each([
    { checkedAt: expect.any(Date), fails: false },
    { checkedAt: null, fails: true },
  ])(
    "settles a fixed outline's redraw with the outline ready (failure: $fails)",
    async ({ checkedAt, fails }) => {
      const title = `Oceans ${randomUUID().slice(0, 8)}`;
      const request = await topicRequest(title);
      await mindMapRequestWorkflow({ learnerMapId: request.id });
      const map = foundRow(await db.query.mindMaps.findFirst({ where: { title } }));

      await db
        .update(tables.mindMaps)
        .set({ redrawOwedAt: new Date(), runId: null, status: "completed", structure })
        .where(eq(tables.mindMaps.id, map.id));

      if (fails) {
        vi.mocked(generateMindMapImage).mockRejectedValueOnce(new Error("draw failed"));
      }

      const outcome = await standaloneMindMapWorkflow({ mindMapId: map.id, redraw: true }).then(
        () => "drawn",
        (error: unknown) => (error instanceof Error ? error.message : String(error)),
      );

      expect(outcome).toBe(fails ? "draw failed" : "drawn");
      expect(generateMindMapStructure).not.toHaveBeenCalled();

      await expect(
        db.query.mindMaps.findFirst({ where: { id: map.id } }).then(foundRow),
      ).resolves.toMatchObject({
        imageCheckedAt: checkedAt,
        redrawAttempts: 1,
        redrawOwedAt: null,
        status: "completed",
        structure,
      });
    },
  );
});
