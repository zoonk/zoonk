import { get } from "@vercel/blob";
import { type SpokenTake, prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { logInfo } from "@zoonk/utils/logger";
import { assert, beforeEach, describe, expect, it, vi } from "vitest";
import { mockAdminSession, mockSession } from "../_test-utils/mock-session";
import { sayInLesson, spokenLesson } from "./_test-utils/spoken-takes";
import {
  getDisputedTakeForAdmin,
  labelDisputedTakeForAdmin,
  listDisputedTakesForAdmin,
  readDisputedTakeRecordingForAdmin,
} from "./disputed-takes-admin";
import { SPOKEN_TAKE_RETENTION_DAYS } from "./spoken-take-contract";

const MISSED = "How much is the hent?";

/** A learner's take, disputed `daysAgo` and sent, in `language`. */
async function sentTake({
  daysAgo = 1,
  language = "en",
}: { daysAgo?: number; language?: string } = {}): Promise<SpokenTake> {
  const [{ steps }, learner] = await Promise.all([spokenLesson(), userFixture()]);
  mockSession(learner.id);
  const grade = await sayInLesson({ heard: MISSED, stepId: steps[0]!.id });
  assert(grade.disputeId);
  const at = new Date(Date.now() - daysAgo * MS_PER_DAY);

  return prisma.spokenTake.update({
    data: {
      disputedAt: at,
      language,
      recordingUrl: `https://store.private.blob.vercel-storage.com/audio/${learner.id}/${grade.disputeId}.webm`,
      sharedAt: at,
    },
    where: { id: grade.disputeId },
  });
}

async function signInStaff() {
  const staff = await userFixture({ role: "admin" });
  mockAdminSession(staff.id);
  return staff;
}

describe("disputed takes in Admin", () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
    vi.mocked(logInfo).mockClear();
  });

  it("is only for staff", async () => {
    const take = await sentTake();
    const learner = await userFixture();
    mockSession(learner.id);

    await expect(listDisputedTakesForAdmin({})).resolves.toStrictEqual({ status: "forbidden" });
    await expect(getDisputedTakeForAdmin(take.id)).resolves.toStrictEqual({ status: "forbidden" });

    await expect(readDisputedTakeRecordingForAdmin(take.id)).resolves.toStrictEqual({
      status: "forbidden",
    });

    await expect(
      labelDisputedTakeForAdmin({
        flaggedWords: [],
        label: "understandable",
        takeId: take.id,
        unscoredWords: [],
      }),
    ).resolves.toStrictEqual({ status: "forbidden" });

    mockSession(null);

    await expect(listDisputedTakesForAdmin({})).resolves.toStrictEqual({ status: "unauthorized" });
  });

  it("lists sent recordings within retention, unlabeled ones oldest first, without logging", async () => {
    const language = `x${crypto.randomUUID().slice(0, 4)}`;

    const [older, newer, expired] = await Promise.all([
      sentTake({ daysAgo: 20, language }),
      sentTake({ daysAgo: 2, language }),
      sentTake({ daysAgo: SPOKEN_TAKE_RETENTION_DAYS + 1, language }),
    ]);

    await signInStaff();
    const unlabeled = await listDisputedTakesForAdmin({ labelState: "unlabeled", language });

    assert(unlabeled.status === "ready");

    expect(unlabeled.total).toBe(2);
    expect(unlabeled.takes.map((take) => take.id)).toStrictEqual([older.id, newer.id]);
    expect(unlabeled.takes.map((take) => take.id)).not.toContain(expired.id);

    expect(unlabeled.takes[0]).toMatchObject({
      expiresAt: new Date(older.disputedAt!.getTime() + SPOKEN_TAKE_RETENTION_DAYS * MS_PER_DAY),
      label: null,
      sentence: older.targetText,
      surface: "lesson",
    });

    expect(logInfo).not.toHaveBeenCalled();

    const all = await listDisputedTakesForAdmin({ language });
    assert(all.status === "ready");

    expect(all.takes.map((take) => take.id)).toStrictEqual([newer.id, older.id]);
  });

  it("reads one take with what the grader heard, and refuses one past retention", async () => {
    const [take, expired] = await Promise.all([
      sentTake(),
      sentTake({ daysAgo: SPOKEN_TAKE_RETENTION_DAYS + 1 }),
    ]);

    const staff = await signInStaff();
    const read = await getDisputedTakeForAdmin(take.id);

    assert(read.status === "ready");

    expect(read.take).toMatchObject({
      grader: { transcript: MISSED },
      id: take.id,
      labeled: null,
      sentenceWords: ["How", "much", "is", "the", "rent?"],
    });

    expect(vi.mocked(logInfo).mock.calls.flat().join("\n")).toContain(staff.id);

    await expect(getDisputedTakeForAdmin(expired.id)).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("saves a label made of the sentence's words, and replaces it when saved again", async () => {
    const take = await sentTake();
    const staff = await signInStaff();

    await expect(
      labelDisputedTakeForAdmin({
        flaggedWords: ["apartment"],
        label: "notUnderstandable",
        takeId: take.id,
        unscoredWords: [],
      }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(
      labelDisputedTakeForAdmin({
        flaggedWords: [],
        label: "notUnderstandable",
        takeId: take.id,
        unscoredWords: [],
      }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(
      labelDisputedTakeForAdmin({
        flaggedWords: ["rent?"],
        label: "notUnderstandable",
        takeId: take.id,
        unscoredWords: ["the"],
      }),
    ).resolves.toMatchObject({
      status: "ready",
      take: {
        labeled: {
          flaggedWords: ["rent?"],
          label: "notUnderstandable",
          labeledBy: { id: staff.id },
          unscoredWords: ["the"],
        },
      },
    });

    await labelDisputedTakeForAdmin({
      flaggedWords: [],
      label: "understandable",
      takeId: take.id,
      unscoredWords: [],
    });

    await expect(
      prisma.spokenTake.findUniqueOrThrow({ where: { id: take.id } }),
    ).resolves.toMatchObject({ flaggedWords: [], label: "understandable", unscoredWords: [] });
  });

  it("answers not found when the take goes while staff label it", async () => {
    const take = await sentTake();
    await signInStaff();
    const findFirst = prisma.spokenTake.findFirst.bind(prisma.spokenTake);

    vi.spyOn(prisma.spokenTake, "findFirst").mockImplementationOnce(
      (args) =>
        findFirst(args).then(async (found) => {
          await prisma.spokenTake.delete({ where: { id: take.id } });
          return found;
        }) as ReturnType<typeof findFirst>,
    );

    await expect(
      labelDisputedTakeForAdmin({
        flaggedWords: [],
        label: "understandable",
        takeId: take.id,
        unscoredWords: [],
      }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("streams a recording to staff and logs who listened", async () => {
    const take = await sentTake();
    const staff = await signInStaff();
    const stream = new Blob([new Uint8Array([1, 2, 3])]).stream();

    vi.mocked(get).mockResolvedValueOnce({ blob: { contentType: "audio/webm" }, stream } as Awaited<
      ReturnType<typeof get>
    >);

    await expect(readDisputedTakeRecordingForAdmin(take.id)).resolves.toStrictEqual({
      contentType: "audio/webm",
      status: "ready",
      stream,
    });

    expect(vi.mocked(get).mock.calls.at(-1)).toStrictEqual([
      take.recordingUrl,
      { access: "private", storeId: "store_private", useCache: false },
    ]);

    expect(vi.mocked(logInfo).mock.calls.flat().join("\n")).toContain(staff.id);
  });
});
