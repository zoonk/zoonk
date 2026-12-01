import { STAFF_PROPOSE_SCOPE, STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { cliTokenFixture } from "../../../../../../packages/auth/src/_test-utils/cli-tokens";
import { staffRequest } from "../_test-utils/requests";
import { sendStaffAuthorization } from "../_test-utils/staff-authorization";
import { POST as audit } from "./route";

const input = { cutoff: "2000-01-01", kind: "words" };

async function signIn(scopes: string[]) {
  const user = await userFixture({ role: "admin" });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  sendStaffAuthorization(`Bearer ${accessToken}`);
  return user;
}

function call(body: unknown = input) {
  return audit(staffRequest({ body, path: "/staff/audit-clips" }));
}

describe("staff clip audit authority", () => {
  it("requires a proposing staff account for a job that can spend", async () => {
    sendStaffAuthorization();
    await expect(call()).resolves.toMatchObject({ status: 401 });

    await signIn([STAFF_READ_SCOPE]);
    const readOnly = await call();
    expect(readOnly.status).toBe(403);
    await expect(readOnly.json()).resolves.toMatchObject({ error: { code: "SCOPE_REQUIRED" } });

    const user = await signIn([STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE]);
    await prisma.user.update({ data: { role: null }, where: { id: user.id } });
    await expect(call()).resolves.toMatchObject({ status: 403 });
  });

  it("refuses the old first-page request even with a proposing login", async () => {
    await signIn([STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE]);

    await expect(call({ kind: input.kind, voicedBefore: input.cutoff })).resolves.toMatchObject({
      status: 400,
    });
  });

  it("restarts the admitted audit when another proposer is told the job is busy", async () => {
    const proposer = await userFixture({ role: "admin" });

    const job = await prisma.staffJob.create({
      data: {
        items: { create: { position: 0, targetId: crypto.randomUUID() } },
        key: "words:2000-01-01T00:00:00.000Z",
        kind: "clipAudit",
        proposerId: proposer.id,
      },
    });

    try {
      await signIn([STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE]);
      vi.mocked(start).mockResolvedValue({ runId: "restarted-audit-lane" } as never);
      const response = await call();
      expect(response.status).toBe(409);

      await expect(response.json()).resolves.toMatchObject({
        error: { code: "BUSY", details: { job: { id: job.id } } },
      });

      expect(start).toHaveBeenCalledExactlyOnceWith(
        expect.any(Function),
        [{ jobId: job.id, lane: 0 }],
        { experimental_hook: { token: `clip-audit:${job.id}:lane:0` } },
      );
    } finally {
      await prisma.staffJob.delete({ where: { id: job.id } });
    }
  });

  it.each([
    { after: "ffffffff-ffff-4fff-8fff-ffffffffffff" },
    { kind: "speech" },
    { cutoff: "yesterday" },
    { url: "https://example.test/clip.mp3" },
  ])("refuses old paging arguments or caller-supplied URLs (%j)", async (overrides) => {
    await signIn([STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE]);
    await expect(call({ ...input, ...overrides })).resolves.toMatchObject({ status: 400 });
  });
});
