import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { parseInvocation } from "./args.ts";
import { runLessonActivities } from "./lesson-activities.ts";

describe(runLessonActivities, () => {
  it("starts a tip job from an ID file and exports the proposal shared with resume", async () => {
    const out = mkdtempSync(join(tmpdir(), "zoonk-lesson-tips-"));
    const lessonId = "671c128e-e332-40e0-9a95-76ebd755e68c";
    const idsFile = join(out, "lessons.txt");
    writeFileSync(idsFile, lessonId);

    const job = {
      counts: { drafted: 1 },
      endedAt: "2026-12-01T00:00:00Z",
      id: "tip-job",
      lessons: 1,
      proposals: 1,
    };

    const proposal = {
      fixes: [{ changes: [{ id: lessonId, model: "Lesson" }] }],
      reason: "Tip steps",
    };

    const send = vi.fn().mockResolvedValue({ failed: [], job, skipped: [] });

    try {
      const { command } = parseInvocation([
        "staff",
        "lesson-tips",
        "--ids-file",
        idsFile,
        "--out",
        out,
      ]);

      const { command: resume } = parseInvocation([
        "staff",
        "lesson-tips",
        "--resume",
        job.id,
        "--out",
        out,
      ]);

      if (command.name !== "lessonActivities" || resume.name !== "lessonActivities") {
        throw new Error("Expected a lesson drafting command.");
      }

      const file = join(out, "proposal-1.json");

      send
        .mockResolvedValueOnce({ job })
        .mockResolvedValueOnce({ job })
        .mockResolvedValueOnce({ proposal });

      await expect(runLessonActivities({ command, log: vi.fn(), send })).resolves.toMatchObject({
        proposals: [file],
      });

      expect(send).toHaveBeenNthCalledWith(1, {
        body: { kind: "tip", lessonIds: [lessonId] },
        method: "POST",
        path: "/staff/lesson-activity-jobs",
      });

      expect(JSON.parse(readFileSync(file, "utf8"))).toStrictEqual(proposal);

      send.mockClear();

      send
        .mockResolvedValueOnce({ job })
        .mockResolvedValueOnce({ job })
        .mockResolvedValueOnce({ proposal: { fixes: [] }, stale: [lessonId] });

      await expect(
        runLessonActivities({ command: resume, log: vi.fn(), send }),
      ).resolves.toMatchObject({ proposals: [], stale: [lessonId] });

      expect(send).toHaveBeenNthCalledWith(1, {
        body: {},
        method: "POST",
        path: "/staff/lesson-activity-jobs/tip-job",
      });

      expect(() => readFileSync(file)).toThrow();
    } finally {
      rmSync(out, { recursive: true });
    }
  });
});
