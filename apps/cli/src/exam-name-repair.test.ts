import { describe, expect, it, vi } from "vitest";
import { parseInvocation } from "./args.ts";
import { runExamNameRepair } from "./exam-name-repair.ts";
import { type StaffJobRequest } from "./staff-job.ts";

describe("staff repair-exam-names", () => {
  it("defaults to a dry run and refuses conflicting scope or write options", () => {
    const args = ["staff", "repair-exam-names"];

    expect(parseInvocation(args).command).toMatchObject({
      body: { apply: false },
      name: "examNameRepair",
    });

    expect(parseInvocation([...args, "--dry-run", "--goal", "goal-a"]).command).toMatchObject({
      body: { apply: false, goalId: "goal-a" },
      name: "examNameRepair",
    });

    expect(() => parseInvocation([...args, "--dry-run", "--apply"])).toThrow();
    expect(() => parseInvocation([...args, "--goal", "goal-a", "--exam", "exam-a"])).toThrow();
  });

  it("follows the wording run and keeps the report for each cursor", async () => {
    const send = vi
      .fn<StaffJobRequest>()
      .mockResolvedValueOnce({ runId: "run-a" })
      .mockResolvedValueOnce({ status: "completed" })
      .mockResolvedValueOnce({ next: "goal-a", report: { goalId: "goal-a", status: "applied" } })
      .mockResolvedValueOnce({ next: null, report: { goalId: "goal-b", status: "applied" } });

    await expect(
      runExamNameRepair({
        command: { body: { apply: true, examBlueprintId: "exam-a" }, name: "examNameRepair" },
        send,
      }),
    ).resolves.toStrictEqual({
      reports: [
        { goalId: "goal-a", status: "applied" },
        { goalId: "goal-b", status: "applied" },
      ],
    });

    expect(send.mock.calls.map(([request]) => request)).toStrictEqual([
      {
        body: { after: undefined, apply: true, examBlueprintId: "exam-a" },
        method: "POST",
        path: "/staff/exam-name-repair",
      },
      { method: "GET", path: "/staff/exam-name-repair?runId=run-a" },
      {
        body: { after: undefined, apply: true, examBlueprintId: "exam-a" },
        method: "POST",
        path: "/staff/exam-name-repair",
      },
      {
        body: { after: "goal-a", apply: true, examBlueprintId: "exam-a" },
        method: "POST",
        path: "/staff/exam-name-repair",
      },
    ]);
  });
});
