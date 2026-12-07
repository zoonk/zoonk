import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { start } from "workflow/api";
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
    const repeated = await post();

    const job = await prisma.staffJob.findFirstOrThrow({
      where: { kind: "examWording", proposerId: user.id },
    });

    expect(first.status).toBe(202);
    await expect(first.json()).resolves.toMatchObject({ jobId: job.id, status: "started" });
    await expect(repeated.json()).resolves.toMatchObject({ jobId: job.id, status: "joined" });

    expect(start).toHaveBeenCalledWith(expect.any(Function), [job.id], {
      hook: { token: `staff-exam-wording:${job.id}` },
    });
  });
});
