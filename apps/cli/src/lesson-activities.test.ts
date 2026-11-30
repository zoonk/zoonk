import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type ApiRequest } from "./args.ts";
import { runLessonActivities } from "./lesson-activities.ts";

function job(counts: Record<string, number>, ended: boolean) {
  return {
    costUsd: 0.5,
    counts: { drafted: 0, failed: 0, queued: 0, running: 0, skipped: 0, ...counts },
    createdAt: "2026-11-30T12:00:00.000Z",
    endedAt: ended ? "2026-11-30T12:05:00.000Z" : null,
    id: "job-1",
    lessons: 300,
    proposals: ended ? 2 : 0,
  };
}

describe(runLessonActivities, () => {
  it("starts the job, follows it until it ends and writes each proposal file", async () => {
    const out = join(mkdtempSync(join(tmpdir(), "zoonk-drafts-")), "drafts");
    const sent: ApiRequest[] = [];
    const lines: string[] = [];

    const answers = [
      { job: job({ queued: 300 }, false), status: "started" },
      { failed: [], job: job({ drafted: 120, queued: 180 }, false), skipped: [] },
      { failed: [], job: job({ drafted: 260, failed: 1, skipped: 39 }, true), skipped: [] },
      {
        failed: [{ lessonId: "lesson-9", reason: "Retry this lesson." }],
        job: job({ drafted: 260, failed: 1, skipped: 39 }, true),
        skipped: [],
      },
    ];

    const send = async (request: ApiRequest) => {
      sent.push(request);
      const page = /proposals\/(?<page>\d)$/u.exec(request.path)?.groups?.page;

      return page
        ? { page: Number(page), proposal: { fixes: [{ page }], reason: "Activities" } }
        : (answers.shift() ?? {});
    };

    const summary = await runLessonActivities({
      command: { lessonIds: ["lesson-1"], name: "lessonActivities", out },
      log: (line) => lines.push(line),
      pollMs: 0,
      send,
    });

    expect(sent[0]).toStrictEqual({
      body: { lessonIds: ["lesson-1"] },
      method: "POST",
      path: "/staff/lesson-activities",
    });

    expect(lines[0]).toContain("--resume job-1");
    expect(lines.at(-1)).toContain("260 drafted, 39 skipped, 1 failed of 300 lessons");

    expect(summary).toMatchObject({
      failed: [{ lessonId: "lesson-9" }],
      proposals: [join(out, "proposal-1.json"), join(out, "proposal-2.json")],
    });

    expect(JSON.parse(readFileSync(join(out, "proposal-2.json"), "utf8"))).toStrictEqual({
      fixes: [{ page: "2" }],
      reason: "Activities",
    });
  });

  it("follows a job it didn't start without claiming lessons", async () => {
    const out = mkdtempSync(join(tmpdir(), "zoonk-drafts-"));
    const sent: ApiRequest[] = [];

    await runLessonActivities({
      command: { jobId: "job-1", name: "lessonActivities", out },
      log: () => null,
      pollMs: 0,
      send: async (request) => {
        sent.push(request);
        return { failed: [], job: { ...job({ skipped: 300 }, true), proposals: 0 }, skipped: [] };
      },
    });

    expect(sent.map(({ method }) => method)).toStrictEqual(["GET", "GET"]);
  });
});
