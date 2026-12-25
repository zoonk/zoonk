import { createHash } from "node:crypto";
import { put } from "@vercel/blob";
import { db, tables } from "@zoonk/db";
import { ONE_SECOND_RECORDING } from "@zoonk/testing/fixtures/recordings";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../../../packages/core/src/_test-utils/mock-session";
import { POST as dispute } from "./[takeId]/dispute/route";
import { POST as sendRecording } from "./[takeId]/recording/route";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (pathname: string) => ({
    url: `https://store.private.blob.vercel-storage.com/${pathname}`,
  })),
}));

/** A wrong take the learner's last grade held. */
async function heldTake() {
  const learner = await userFixture();
  const id = crypto.randomUUID();

  await db
    .insert(tables.spokenTakes)
    .values({
      audioSha256: createHash("sha256").update(ONE_SECOND_RECORDING).digest("hex"),
      context: {},
      id,
      language: "en",
      mediaType: "audio/webm",
      questionId: crypto.randomUUID(),
      surface: "lesson",
      targetText: "How much is the rent?",
      transcript: "How much is the hent?",
      userId: learner.id,
      userLanguage: "pt",
      words: [],
    });

  mockSession(learner.id);
  return { learner, takeId: id };
}

function postDispute(takeId: string) {
  return dispute(new Request(`http://localhost/v1/spoken-takes/${takeId}/dispute`), {
    params: Promise.resolve({ takeId }),
  });
}

function postRecording(takeId: string, bytes: Uint8Array) {
  const form = new FormData();
  form.set("audio", new File([new Uint8Array(bytes)], "take.webm", { type: "audio/webm" }));

  return sendRecording(
    new NextRequest(`http://localhost/v1/spoken-takes/${takeId}/recording`, {
      body: form,
      method: "POST",
    }),
    { params: Promise.resolve({ takeId }) },
  );
}

describe("POST /v1/spoken-takes/{takeId}/dispute", () => {
  it("needs a session and a take id", async () => {
    mockSession(null);

    await expect(postDispute(crypto.randomUUID())).resolves.toMatchObject({ status: 401 });

    const { learner } = await heldTake();
    mockSession(learner.id);

    await expect(postDispute("not-a-take")).resolves.toMatchObject({ status: 400 });
    await expect(postDispute(crypto.randomUUID())).resolves.toMatchObject({ status: 404 });
  });

  it("disputes the learner's held take and answers the same when repeated", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
    const { takeId } = await heldTake();

    const first = await postDispute(takeId);

    expect(first.status).toBe(200);
    await expect(first.json()).resolves.toStrictEqual({ recording: "wanted", status: "disputed" });

    const again = await postDispute(takeId);

    await expect(again.json()).resolves.toStrictEqual({ recording: "wanted", status: "disputed" });
  });
});

describe("POST /v1/spoken-takes/{takeId}/recording", () => {
  it("keeps the graded recording of a disputed take and refuses other bytes", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
    const { learner, takeId } = await heldTake();

    await expect(postRecording(takeId, ONE_SECOND_RECORDING)).resolves.toMatchObject({
      status: 404,
    });

    await postDispute(takeId);

    const other = new Uint8Array([...ONE_SECOND_RECORDING.slice(0, -1), 0]);
    const refused = await postRecording(takeId, other);

    expect(refused.status).toBe(400);
    await expect(refused.json()).resolves.toMatchObject({ error: { code: "INVALID_AUDIO" } });

    const stored = await postRecording(takeId, ONE_SECOND_RECORDING);

    expect(stored.status).toBe(200);
    await expect(stored.json()).resolves.toStrictEqual({ status: "stored" });
    expect(vi.mocked(put).mock.calls.at(-1)?.[0]).toBe(`audio/${learner.id}/${takeId}.webm`);

    mockSession(null);

    await expect(postRecording(takeId, ONE_SECOND_RECORDING)).resolves.toMatchObject({
      status: 401,
    });
  });
});
