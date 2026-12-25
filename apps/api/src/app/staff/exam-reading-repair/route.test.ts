import { readNoticeAgainWorkflow } from "@/workflows/freshness/read-notice-again-workflow";
import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { signInStaff, staffRequest } from "../_test-utils/requests";
import { POST as postRepair } from "./route";

const REPAIR_SCOPES = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE];

function repair(examBlueprintId: string, apply = false) {
  return postRepair(
    staffRequest({ body: { apply, examBlueprintId }, path: "/staff/exam-reading-repair" }),
  );
}

async function exam(attrs: Parameters<typeof examBlueprintFixture>[0] = {}) {
  const source = await sourceFixture();
  return examBlueprintFixture({ name: "Physics", sourceId: source.id, ...attrs });
}

describe("exam reading repair", () => {
  beforeEach(() => {
    vi.mocked(start).mockResolvedValue({ runId: "reading-run" } as never);
  });

  it("names the exam for a read login and reads its notice again only with repair access", async () => {
    const shared = await exam();
    await signInStaff({ scopes: [STAFF_READ_SCOPE] });

    const preview = await repair(shared.id);

    await expect(preview.json()).resolves.toStrictEqual({ exam: "Physics", status: "preview" });

    const refused = await repair(shared.id, true);

    expect(refused.status).toBe(403);
    expect(start).not.toHaveBeenCalled();

    await signInStaff({ scopes: REPAIR_SCOPES });
    const applied = await repair(shared.id, true);

    await expect(applied.json()).resolves.toStrictEqual({
      exam: "Physics",
      runId: "reading-run",
      status: "started",
    });

    expect(vi.mocked(start).mock.calls).toStrictEqual([
      [readNoticeAgainWorkflow, [{ examBlueprintId: shared.id }], expect.anything()],
    ]);
  });

  it("never reads a learner's own exam again", async () => {
    const owner = await userFixture();
    const own = await exam({ ownerId: owner.id, visibility: "private" });
    await signInStaff({ scopes: REPAIR_SCOPES });

    const refused = await repair(own.id, true);

    expect(refused.status).toBe(404);
    expect(start).not.toHaveBeenCalled();
  });
});
