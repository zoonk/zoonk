import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { getHookByToken, getRun } from "workflow/api";
import { mockLastRunEvent } from "../../../mocks/workflow-runtime";
import { findActiveMapRun } from "./read-map-run";

describe(findActiveMapRun, () => {
  it("follows a new holder before it records itself, then releases it if it stalls", async () => {
    const map = { id: crypto.randomUUID(), kind: "chapter" as const, runId: "ended" };

    vi.mocked(getHookByToken).mockResolvedValue({ runId: "new" } as Awaited<
      ReturnType<typeof getHookByToken>
    >);

    vi.mocked(getRun).mockImplementation(
      (id) =>
        ({
          exists: Promise.resolve(true),
          status: Promise.resolve(id === "ended" ? "failed" : "running"),
        }) as ReturnType<typeof getRun>,
    );

    mockLastRunEvent("new", {
      createdAt: new Date(Date.now() - 11 * MS_PER_MINUTE),
      eventType: "step_started",
    });

    await expect(findActiveMapRun(map)).resolves.toBe("new");
    expect(getHookByToken).toHaveBeenCalledWith(`mind-map:${map.id}`);

    mockLastRunEvent("new", {
      createdAt: new Date(Date.now() - 31 * MS_PER_MINUTE),
      eventType: "step_started",
    });

    await expect(findActiveMapRun({ ...map, runId: "new" })).resolves.toBeNull();
  });
});
