import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { vi } from "vitest";
import { cliTokenFixture } from "../../../../auth/src/_test-utils/cli-tokens";

export async function signInCli(scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]) {
  const user = await userFixture({ role: "admin" });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}
