import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type ApiRequest } from "./args.ts";
import { runLessonActivities } from "./lesson-activities.ts";

function job(counts: Record<string, number>, proposals: number | null) {
  return {
    costUsd: 0.5,
    counts: { drafted: 0, failed: 0, queued: 0, running: 0, skipped: 0, ...counts },
    createdAt: "2026-11-30T12:00:00.000Z",
    endedAt: proposals === null ? null : "2026-11-30T12:05:00.000Z",
    id: "job-1",
    lessons: 300,
    proposals: proposals ?? 0,
  };
}

/** A fake API: the job's answers in order, and each proposal page's fixes. */
function fakeApi(answers: object[], pages: Record<string, object>) {
  const sent: ApiRequest[] = [];

  const send = async (request: ApiRequest) => {
    sent.push(request);
    const page = /proposals\/(?<page>\d)$/u.exec(request.path)?.groups?.page;
    return page ? { ...pages[page] } : { ...answers.shift() };
  };

  return { send, sent };
}

describe(runLessonActivities, () => {
  it("starts the job, follows it until it ends and writes each proposal file", async () => {
    const out = join(mkdtempSync(join(tmpdir(), "zoonk-drafts-")), "drafts");
    const lines: string[] = [];

    const { send, sent } = fakeApi(
      [
        { job: job({ queued: 300 }, null), status: "started" },
        { failed: [], job: job({ drafted: 120, queued: 180 }, null), skipped: [] },
        {
          failed: [{ lessonId: "lesson-9", reason: "Retry this lesson." }],
          job: job({ drafted: 260, failed: 1, skipped: 39 }, 2),
          skipped: [],
        },
      ],
      {
        "1": { proposal: { fixes: [{ page: 1 }], reason: "Activities" }, stale: [] },
        "2": { proposal: { fixes: [{ page: 2 }], reason: "Activities" }, stale: ["lesson-4"] },
      },
    );

    const summary = await runLessonActivities({
      command: { lessonIds: ["lesson-1"], name: "lessonActivities", out },
      log: (line) => lines.push(line),
      pollMs: 0,
      send,
    });

    expect(sent[0]).toStrictEqual({
      body: { lessonIds: ["lesson-1"] },
      method: "POST",
      path: "/staff/lesson-activity-jobs",
    });

    expect(lines[0]).toContain("--resume job-1");
    expect(lines.at(-1)).toContain("260 drafted, 39 skipped, 1 failed of 300 lessons");

    expect(summary).toMatchObject({
      failed: [{ lessonId: "lesson-9" }],
      proposals: [join(out, "proposal-1.json"), join(out, "proposal-2.json")],
      stale: ["lesson-4"],
    });

    expect(JSON.parse(readFileSync(join(out, "proposal-2.json"), "utf8"))).toStrictEqual({
      fixes: [{ page: 2 }],
      reason: "Activities",
    });
  });

  it("resumes the job it follows now and then, so a lane that stopped starts again", async () => {
    const out = mkdtempSync(join(tmpdir(), "zoonk-drafts-"));
    writeFileSync(join(out, "proposal-1.json"), "{}");
    writeFileSync(join(out, "notes.md"), "kept");
    const running = { job: job({ running: 1 }, null) };

    const { send, sent } = fakeApi(
      [
        running,
        ...Array.from({ length: 12 }, () => running),
        { failed: [], job: job({ skipped: 300 }, 0), skipped: [] },
      ],
      {},
    );

    await runLessonActivities({
      command: { jobId: "job-1", name: "lessonActivities", out },
      log: () => null,
      pollMs: 0,
      send,
    });

    expect(sent.map(({ method }) => method)).toStrictEqual([
      "POST",
      ...Array.from({ length: 11 }, () => "GET"),
      "POST",
      "GET",
    ]);

    // Every draft went stale since the earlier export, so its file is gone; other files stay.
    expect(readdirSync(out)).toStrictEqual(["notes.md"]);
  });
});
