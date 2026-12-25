import { get } from "@vercel/blob";
import { db, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../../../../packages/auth/src/_test-utils/cli-tokens";
import { signInStaff } from "../_test-utils/requests";
import { sendStaffAuthorization } from "../_test-utils/staff-authorization";
import { GET as readRecording } from "./[takeId]/recording/route";
import { GET as listTakes } from "./route";

vi.mock("@vercel/blob", () => ({ get: vi.fn() }));

const SENTENCE = "How much is the rent?";

/** A take a learner disputed and sent `daysAgo`, labeled as `label`. */
async function labeledTake({
  daysAgo = 1,
  label,
}: {
  daysAgo?: number;
  label: "notUnderstandable" | "understandable" | "unusable" | null;
}) {
  const learner = await userFixture();
  const id = crypto.randomUUID();
  const at = new Date(Date.now() - daysAgo * MS_PER_DAY);

  return db
    .insert(tables.spokenTakes)
    .values({
      audioSha256: "0".repeat(64),
      context: {},
      disputedAt: at,
      flaggedWords: label === "notUnderstandable" ? ["rent?"] : [],
      id,
      label,
      labeledAt: label ? at : null,
      language: "en",
      mediaType: "audio/webm",
      questionId: crypto.randomUUID(),
      recordingUrl: `https://store.private.blob.vercel-storage.com/audio/${learner.id}/${id}.webm`,
      sharedAt: at,
      surface: "lesson",
      targetText: SENTENCE,
      transcript: "How much is the hent?",
      userId: learner.id,
      userLanguage: "pt",
      words: [],
    })
    .returning()
    .then(foundRow);
}

async function listAll(): Promise<{ id: string }[]> {
  const takes: { id: string }[] = [];
  let cursor: string | null = null;

  do {
    const query: string = cursor ? `?cursor=${cursor}` : "";
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the last.
    const response = await listTakes(new Request(`http://localhost/staff/disputed-takes${query}`));

    expect(response.status).toBe(200);

    // oxlint-disable-next-line no-await-in-loop -- Read before asking for the next page.
    const page = (await response.json()) as { nextCursor: string | null; takes: { id: string }[] };
    takes.push(...page.takes);
    cursor = page.nextCursor;
  } while (cursor);

  return takes;
}

function requestList() {
  return listTakes(new Request("http://localhost/staff/disputed-takes"));
}

describe("staff disputed takes for the grader eval", () => {
  it("refuses a missing token and a learner's CLI login", async () => {
    sendStaffAuthorization();

    await expect(requestList()).resolves.toMatchObject({ status: 401 });

    const learner = await userFixture();
    const { accessToken } = await cliTokenFixture({ user: learner });
    sendStaffAuthorization(`Bearer ${accessToken}`);

    await expect(requestList()).resolves.toMatchObject({ status: 403 });

    const take = await labeledTake({ label: "understandable" });

    await expect(
      readRecording(new Request("http://localhost"), {
        params: Promise.resolve({ takeId: take.id }),
      }),
    ).resolves.toMatchObject({ status: 403 });
  });

  it("lists labeled takes within retention, in the shape of the eval's cases", async () => {
    const [understood, flagged, unusable, unlabeled, expired] = await Promise.all([
      labeledTake({ label: "understandable" }),
      labeledTake({ label: "notUnderstandable" }),
      labeledTake({ label: "unusable" }),
      labeledTake({ label: null }),
      labeledTake({ daysAgo: 91, label: "understandable" }),
    ]);

    await signInStaff();
    const listed = await listAll();
    const ids = listed.map((take) => take.id);

    expect(ids).toStrictEqual(expect.arrayContaining([understood.id, flagged.id]));

    for (const id of [unusable.id, unlabeled.id, expired.id]) {
      expect(ids).not.toContain(id);
    }

    const response = await listTakes(new Request("http://localhost/staff/disputed-takes"));
    const page = (await response.json()) as { takes: unknown[] };

    expect(page.takes).toStrictEqual(
      expect.arrayContaining([
        {
          flaggedWords: ["rent?"],
          id: flagged.id,
          label: "notUnderstandable",
          language: "en",
          learnerLanguage: "pt",
          mediaType: "audio/webm",
          targetText: SENTENCE,
          unscoredWords: [],
        },
      ]),
    );
  });

  it("streams a labeled take's recording without caching, and nothing for an unlabeled one", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");

    const [labeled, unlabeled] = await Promise.all([
      labeledTake({ label: "understandable" }),
      labeledTake({ label: null }),
    ]);

    await signInStaff();

    vi.mocked(get).mockResolvedValueOnce({
      blob: { contentType: "audio/webm" },
      stream: new Blob([new Uint8Array([1, 2, 3])]).stream(),
    } as Awaited<ReturnType<typeof get>>);

    const response = await readRecording(new Request("http://localhost"), {
      params: Promise.resolve({ takeId: labeled.id }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-type")).toBe("audio/webm");
    expect(new Uint8Array(await response.arrayBuffer())).toStrictEqual(new Uint8Array([1, 2, 3]));

    await expect(
      readRecording(new Request("http://localhost"), {
        params: Promise.resolve({ takeId: unlabeled.id }),
      }),
    ).resolves.toMatchObject({ status: 404 });
  });
});
