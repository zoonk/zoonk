import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { runClipAudit } from "./audit-clips.ts";

describe(runClipAudit, () => {
  it("restarts stopped lanes while following an audit and exports fresh proposals and the report", async () => {
    const out = mkdtempSync(join(tmpdir(), "zoonk-audit-"));
    writeFileSync(join(out, "audit-proposal-3.json"), "{}");
    writeFileSync(join(out, "notes.md"), "keep");

    const running = {
      job: { clips: 252, counts: { running: 2 }, endedAt: null, id: "job-1", proposals: 0 },
    };

    const done = {
      job: {
        ...running.job,
        counts: { failed: 1, flagged: 251 },
        endedAt: "2026-12-01T12:00:00Z",
        proposals: 2,
      },
    };

    const fixes = Array.from({ length: 250 }, (_, index) => ({
      changes: [{ id: String(index), model: "Word", revoice: true }],
    }));

    const send = vi.fn().mockResolvedValueOnce(running).mockResolvedValueOnce(running);

    for (let check = 0; check < 11; check += 1) {
      send.mockResolvedValueOnce(running);
    }

    send
      .mockResolvedValueOnce(done)
      .mockResolvedValueOnce({
        proposal: { fixes, reason: "Extra speech" },
        stale: [],
        unchecked: [],
        unsupported: [],
      })
      .mockResolvedValueOnce({
        proposal: { fixes: [], reason: "Extra speech" },
        stale: [],
        unchecked: [{ id: "failed" }],
        unsupported: [{ id: "unsupported" }],
      });

    const summary = await runClipAudit({
      command: { kind: "words", name: "auditClips", out, voicedBefore: "2026-11-28" },
      log: () => null,
      pollMs: 0,
      send,
    });

    expect(send.mock.calls[0]).toStrictEqual([
      {
        body: { kind: "words", voicedBefore: "2026-11-28" },
        method: "POST",
        path: "/staff/audit-clips",
      },
    ]);

    expect(send.mock.calls[12]).toStrictEqual([
      { body: {}, method: "POST", path: "/staff/audit-clips/job-1" },
    ]);

    expect(summary.proposals).toStrictEqual([join(out, "audit-proposal-1.json")]);

    expect(JSON.parse(readFileSync(join(out, "audit-proposal-1.json"), "utf8"))).toStrictEqual({
      fixes,
      reason: "Extra speech",
    });

    expect(JSON.parse(readFileSync(summary.report, "utf8"))).toStrictEqual({
      stale: [],
      unchecked: [{ id: "failed" }],
      unsupported: [{ id: "unsupported" }],
    });

    expect(readdirSync(out).toSorted()).toStrictEqual([
      "audit-proposal-1.json",
      "audit-report.json",
      "notes.md",
    ]);
  });
});
