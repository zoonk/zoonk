import { userFixture } from "@zoonk/testing/fixtures/users";
import { cliTokenFixture } from "../../../../../../packages/auth/src/_test-utils/cli-tokens";
import { sendStaffAuthorization } from "./staff-authorization";

export function staffRequest({ path, body }: { path: string; body: unknown }) {
  return new Request(`http://localhost${path}`, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
}

export async function signInStaff({ scopes }: { scopes?: string[] } = {}) {
  const user = await userFixture({ role: "admin" });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  sendStaffAuthorization(`Bearer ${accessToken}`);
  return { accessToken, user };
}
