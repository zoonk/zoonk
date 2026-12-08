import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { getRun, start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { cliTokenFixture } from "../../../../../../packages/auth/src/_test-utils/cli-tokens";
import { sendStaffAuthorization } from "../_test-utils/staff-authorization";
import { POST as post } from "./route";

describe(post, () => {
  it("requires repair access and rejoins a release job that is already running", async () => {
    const user = await userFixture({ role: "admin" });

    const token = async (scopes: string[]) => {
      const credentials = await cliTokenFixture({ scopes, user });
      sendStaffAuthorization(`Bearer ${credentials.accessToken}`);
    };

    await token([STAFF_READ_SCOPE]);

    const refused = await post();

    expect(refused.status).toBe(403);
    expect(start).not.toHaveBeenCalled();

    await token([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);
    const first = await post();

    vi.mocked(start).mockRejectedValueOnce(
      new HookConflictError("staff-exam-wording", "started-run"),
    );

    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as ReturnType<typeof getRun>);

    const repeated = await post();

    expect(first.status).toBe(202);
    await expect(first.json()).resolves.toStrictEqual({ runId: "started-run" });
    await expect(repeated.json()).resolves.toStrictEqual({ runId: "started-run" });
    expect(start).toHaveBeenCalledTimes(2);

    expect(start).toHaveBeenNthCalledWith(1, expect.any(Function), [], {
      hook: { token: "staff-exam-wording" },
    });

    expect(start).toHaveBeenNthCalledWith(2, expect.any(Function), [], {
      hook: { token: "staff-exam-wording" },
    });
  });
});
