import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { checkClipReading } from "@zoonk/ai/tasks/audio/check-clip-reading";
import { STAFF_PROPOSE_SCOPE, STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { aiOrganizationFixture, organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import {
  auditClaimedClip,
  claimNextStaffJobItem,
  endStaffJob,
  failClipAuditItem,
} from "./audit-clips";
import { readClipAudit, startClipAudit } from "./clip-audit-jobs";
import { readClipAuditProposal } from "./clip-audit-proposals";

vi.mock("@zoonk/ai/tasks/audio/check-clip-ending", () => ({ checkClipEnding: vi.fn() }));
vi.mock("@zoonk/ai/tasks/audio/check-clip-reading", () => ({ checkClipReading: vi.fn() }));

const listen = vi.mocked(checkClipEnding, { partial: true });
const hearReading = vi.mocked(checkClipReading, { partial: true });
const cutoff = "2000-01-02";
const old = new Date("2000-01-01");
const input = { cutoff, kind: "words" };
const ownedJobs: string[] = [];
const ownedWords: string[] = [];

async function wordFixture({
  audioGeneratedAt = old,
  privateOrg = false,
  targetLanguage = "en",
}: { audioGeneratedAt?: Date | null; privateOrg?: boolean; targetLanguage?: string } = {}) {
  const { id: organizationId } = await (privateOrg
    ? organizationFixture()
    : aiOrganizationFixture());

  const key = crypto.randomUUID();

  const word = await prisma.word.create({
    data: {
      audioGeneratedAt,
      audioUrl: `https://example.test/${key}.mp3`,
      organizationId,
      targetLanguage,
      word: `living in ${key}`,
    },
  });

  ownedWords.push(word.id);
  return word;
}

async function makeJob(words: Awaited<ReturnType<typeof wordFixture>>[]) {
  const job = await prisma.staffJob.create({
    data: {
      items: {
        create: words.map((word, position) => ({
          position,
          source: word.audioUrl,
          targetId: word.id,
        })),
      },
      key: "words:2000-01-02T00:00:00.000Z",
      kind: "clipAudit",
      proposerId: crypto.randomUUID(),
    },
  });

  ownedJobs.push(job.id);
  return job.id;
}

async function auditUntilDone(item: { jobId: string; targetId: string }) {
  if (await auditClaimedClip(item, "added")) {
    await auditClaimedClip(item, "reading");
  }
}

async function runItem(jobId: string) {
  const targetId = await claimNextStaffJobItem({ jobId, lane: 0 });

  if (targetId) {
    await auditUntilDone({ jobId, targetId });
  }

  return targetId;
}

function revoiceFix(
  word: Awaited<ReturnType<typeof wordFixture>>,
  status: "proposed" | "rejected",
) {
  return prisma.contentFix.create({
    data: {
      batchId: crypto.randomUUID(),
      changes: [
        {
          before: {
            audioGeneratedAt: word.audioGeneratedAt?.toISOString() ?? null,
            audioModel: null,
            audioPromptVersion: null,
            audioRunId: null,
            audioUrl: word.audioUrl,
          },
          id: word.id,
          model: "Word",
          op: "revoice",
          text: word.word,
        },
      ],
      effects: [],
      media: [],
      proposerClientId: "test",
      reason: "Fix the word",
      status,
      unit: "word",
      unitId: word.id,
    },
  });
}

describe("clip audit jobs", () => {
  beforeEach(async () => {
    const user = await userFixture({ role: "admin" });

    const { accessToken } = await cliTokenFixture({
      scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE],
      user,
    });

    vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("mp3"));
    listen.mockReset();

    listen.mockResolvedValue({
      data: { added: "none", heard: "living in" },
      provenance: { costUsd: 0.01 } as never,
    });

    hearReading.mockReset();

    hearReading.mockResolvedValue({
      data: { heard: "ˈlɪvɪŋ ɪn", reading: "right" },
      provenance: { costUsd: 0.01 } as never,
    });
  });

  afterEach(async () => {
    const ids = ownedWords.splice(0);
    await prisma.staffJob.deleteMany({ where: { id: { in: ownedJobs.splice(0) } } });
    await prisma.clipAudit.deleteMany({ where: { clipId: { in: ids } } });
    await prisma.contentFix.deleteMany({ where: { unitId: { in: ids } } });
    await prisma.word.deleteMany({ where: { id: { in: ids } } });
  });

  it("takes one shared library snapshot and concurrent equivalent starts join it", async () => {
    const [before, unstamped, boundary, privateClip] = await Promise.all([
      wordFixture(),
      wordFixture({ audioGeneratedAt: null }),
      wordFixture({ audioGeneratedAt: new Date(cutoff) }),
      wordFixture({ privateOrg: true }),
    ]);

    await prisma.clipAudit.create({
      data: {
        added: "none",
        audioUrl: before.audioUrl!,
        claimExpiresAt: old,
        clipId: before.id,
        unit: "word",
      },
    });

    const results = await Promise.all([
      startClipAudit(input),
      startClipAudit({ ...input, cutoff: "2000-01-01T19:00:00-05:00" }),
    ]);

    const started = results.find((result) => result.status === "started");

    if (!started || !("job" in started) || !started.job) {
      throw new Error(JSON.stringify(results));
    }

    const { id: jobId } = started.job;
    ownedJobs.push(jobId);

    expect(results).toContainEqual(
      expect.objectContaining({ job: expect.objectContaining({ id: jobId }), status: "joined" }),
    );

    await expect(startClipAudit({ ...input, cutoff: "2000-01-03" })).resolves.toMatchObject({
      job: { id: jobId },
      status: "busy",
    });

    const targets = await prisma.staffJobItem.findMany({
      select: { targetId: true },
      where: { jobId },
    });

    expect(targets.map(({ targetId }) => targetId)).toStrictEqual(
      expect.arrayContaining([before.id, unstamped.id]),
    );

    expect(targets.map(({ targetId }) => targetId)).not.toContain(boundary.id);
    expect(targets.map(({ targetId }) => targetId)).not.toContain(privateClip.id);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("counts new verdicts against the rolling cap and keeps cached audits free", async () => {
    const word = await wordFixture();

    const spent = await prisma.staffJob.create({
      data: {
        endedAt: new Date(),
        key: "spent",
        kind: "clipAudit",
        proposerId: crypto.randomUUID(),
        reserved: 40_000,
      },
    });

    ownedJobs.push(spent.id);

    await expect(startClipAudit(input)).resolves.toMatchObject({ status: "limited" });

    await prisma.staffJob.update({ data: { reserved: 39_999 }, where: { id: spent.id } });

    await expect(startClipAudit(input)).resolves.toMatchObject({ status: "limited" });

    await expect(
      prisma.staffJob.count({ where: { endedAt: null, kind: "clipAudit" } }),
    ).resolves.toBe(0);

    await prisma.clipAudit.create({
      data: {
        added: "none",
        audioUrl: word.audioUrl!,
        claimExpiresAt: old,
        clipId: word.id,
        reading: "right",
        unit: "word",
      },
    });

    const result = await startClipAudit(input);

    if (!("job" in result) || !result.job) {
      throw new Error(JSON.stringify(result));
    }

    ownedJobs.push(result.job.id);

    await expect(
      prisma.staffJob.findUnique({ where: { id: result.job.id } }),
    ).resolves.toMatchObject({ reserved: 0 });

    expect(listen).not.toHaveBeenCalled();
    expect(hearReading).not.toHaveBeenCalled();
  });

  it("keeps the claim recoverable and records the verdict and its cost once for reruns", async () => {
    const word = await wordFixture();
    const jobId = await makeJob([word]);
    const item = { jobId, targetId: word.id };
    const paused = Promise.withResolvers<null>();
    const listening = Promise.withResolvers<null>();

    const result = {
      data: { added: "none", heard: "living in" } as const,
      provenance: { costUsd: 0.014 } as never,
    };

    hearReading.mockResolvedValueOnce({
      data: { heard: "ˈlɪvɪŋ taʊn", reading: "otherWords" },
      provenance: { costUsd: 0.01 } as never,
    });

    listen.mockImplementationOnce(async () => {
      listening.resolve(null);
      await paused.promise;
      return result;
    });

    await expect(claimNextStaffJobItem({ jobId, lane: 0 })).resolves.toBe(word.id);
    await expect(claimNextStaffJobItem({ jobId, lane: 0 })).resolves.toBe(word.id);
    await expect(claimNextStaffJobItem({ jobId, lane: 1 })).resolves.toBeNull();

    const first = auditClaimedClip(item, "added");
    await listening.promise;

    await expect(auditClaimedClip(item, "added")).rejects.toThrow("holds this recording");

    paused.resolve(null);

    await expect(first).resolves.toBe(true);
    await expect(auditClaimedClip(item, "added")).resolves.toBe(true);
    await expect(auditClaimedClip(item, "reading")).resolves.toBe(false);
    await expect(auditClaimedClip(item, "reading")).resolves.toBe(false);

    await endStaffJob(jobId);

    await expect(readClipAudit({ jobId })).resolves.toMatchObject({
      job: { costUsd: 0.024, counts: { flagged: 1 }, proposals: 1 },
      status: "ready",
    });

    const rerun = await makeJob([word]);
    await runItem(rerun);
    await endStaffJob(rerun);

    await expect(readClipAudit({ jobId: rerun })).resolves.toMatchObject({
      job: { costUsd: 0, counts: { flagged: 1 } },
    });

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(listen).toHaveBeenCalledOnce();
    expect(hearReading).toHaveBeenCalledOnce();
  });

  it("flags a clip that says another word and retries only the check that failed", async () => {
    const word = await wordFixture({ targetLanguage: "it" });
    const jobId = await makeJob([word]);

    hearReading.mockRejectedValueOnce(new Error("Provider unavailable"));

    hearReading.mockResolvedValueOnce({
      data: { heard: "ˈmuj.tɐ", reading: "otherWords" },
      provenance: { costUsd: 0.02 } as never,
    });

    await expect(runItem(jobId)).rejects.toThrow("Listen failed.");

    await runItem(jobId);
    await endStaffJob(jobId);

    await expect(readClipAudit({ jobId })).resolves.toMatchObject({
      job: { costUsd: 0.03, counts: { flagged: 1 } },
    });

    await expect(readClipAuditProposal({ jobId, page: 1 })).resolves.toMatchObject({
      proposal: { fixes: [{ changes: [{ id: word.id, model: "Word", revoice: true }] }] },
    });

    expect(listen).toHaveBeenCalledOnce();
    expect(hearReading).toHaveBeenCalledTimes(2);
  });

  it("releases failed model attempts and reports final failures without hiding other verdicts", async () => {
    const [failed, flagged, unsupported] = await Promise.all([
      wordFixture(),
      wordFixture(),
      wordFixture({ targetLanguage: "zxx" }),
    ]);

    const jobId = await makeJob([failed, flagged, unsupported]);

    listen.mockRejectedValueOnce(new Error("Provider unavailable"));
    listen.mockRejectedValueOnce(new Error("Provider unavailable"));

    listen.mockResolvedValue({
      data: { added: "sound", heard: "Extra sound" },
      provenance: { costUsd: 0.01 } as never,
    });

    await expect(runItem(jobId)).rejects.toThrow("Listen failed.");
    await expect(runItem(jobId)).rejects.toThrow("Listen failed.");

    await failClipAuditItem({ jobId, targetId: failed.id });
    await runItem(jobId);
    await runItem(jobId);
    await endStaffJob(jobId);

    await expect(readClipAuditProposal({ jobId, page: 1 })).resolves.toMatchObject({
      proposal: { fixes: [{ changes: [{ id: flagged.id, model: "Word", revoice: true }] }] },
      unchecked: [{ id: failed.id, reason: "Listen failed." }],
      unsupported: [{ heard: "Extra sound", id: unsupported.id, reading: null }],
    });

    await prisma.word.update({
      data: { audioUrl: "https://example.test/new.mp3" },
      where: { id: flagged.id },
    });

    await expect(readClipAuditProposal({ jobId, page: 1 })).resolves.toMatchObject({
      proposal: { fixes: [] },
      stale: [{ id: flagged.id }],
    });
  });

  it("proposes a clip whose ending was flagged before the reading check existed", async () => {
    const word = await wordFixture();
    const jobId = await makeJob([word]);

    await prisma.clipAudit.create({
      data: {
        added: "speech",
        audioUrl: word.audioUrl!,
        claimExpiresAt: old,
        clipId: word.id,
        heard: "living in town",
        unit: "word",
      },
    });

    await prisma.staffJobItem.updateMany({ data: { status: "flagged" }, where: { jobId } });
    await endStaffJob(jobId);

    await expect(readClipAuditProposal({ jobId, page: 1 })).resolves.toMatchObject({
      proposal: { fixes: [{ changes: [{ id: word.id, model: "Word", revoice: true }] }] },
      stale: [],
    });

    const rerun = await makeJob([word]);
    await runItem(rerun);

    await expect(
      prisma.staffJobItem.findUnique({
        where: { jobId_targetId: { jobId: rerun, targetId: word.id } },
      }),
    ).resolves.toMatchObject({ costUsd: null, status: "flagged" });

    expect(listen).not.toHaveBeenCalled();
    expect(hearReading).not.toHaveBeenCalled();
  });

  it("skips a replaced recording and honors pending and rejected revoice fixes at claim time", async () => {
    const [changed, proposed, rejected, eligible] = await Promise.all([
      wordFixture(),
      wordFixture(),
      wordFixture(),
      wordFixture(),
    ]);

    const jobId = await makeJob([changed, proposed, rejected, eligible]);

    await Promise.all([
      prisma.word.update({
        data: { audioUrl: "https://example.test/new.mp3" },
        where: { id: changed.id },
      }),
      revoiceFix(proposed, "proposed"),
      revoiceFix(rejected, "rejected"),
    ]);

    await runItem(jobId);
    await runItem(jobId);
    await runItem(jobId);
    await runItem(jobId);
    await endStaffJob(jobId);

    await expect(readClipAudit({ jobId })).resolves.toMatchObject({
      job: { counts: { clean: 1, skipped: 3 } },
    });

    expect(listen).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ text: eligible.word }),
    );

    expect(hearReading).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ text: eligible.word }),
    );
  });
});
