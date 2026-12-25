import { db, foundRow, tables } from "@zoonk/db";
import { headers } from "next/headers";
import { vi } from "vitest";
import { connectedToolFixture } from "../../../auth/src/_test-utils/brand-tools";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import {
  BRANDS_CLI_CLIENT_ID,
  BRAND_PROPOSE_SCOPE,
  BRAND_READ_SCOPE,
} from "../../../auth/src/brand-access-contract";
import { mockSession } from "./mock-session";

type Person = Parameters<typeof connectedToolFixture>[0]["user"];

export { fetchToolMetadata } from "../../../auth/src/_test-utils/brand-tools";

/** The next request carries this token, and nobody is signed in beside it. */
function sendToken(token: string): void {
  mockSession(null);
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${token}` }));
}

export function sendNoToken(): void {
  mockSession(null);
  vi.mocked(headers).mockResolvedValue(new Headers());
}

export async function connectTool(input: { organizationId: string; scope?: string; user: Person }) {
  const tool = await connectedToolFixture(input);
  sendToken(tool.accessToken);
  return tool;
}

/** Our command line, which works for every company its person is in. */
export async function logInCommandLine(user: Parameters<typeof cliTokenFixture>[0]["user"]) {
  const login = await cliTokenFixture({
    clientId: BRANDS_CLI_CLIENT_ID,
    scopes: [BRAND_READ_SCOPE, BRAND_PROPOSE_SCOPE, "offline_access"],
    user,
  });

  sendToken(login.accessToken);
  return login;
}

/** Someone who brought a problem to the company, agreed it sees them, and finished a lesson. */
export async function customerFixture({
  consentedAt = new Date(),
  organizationId,
  problemId,
  prompt,
  user,
}: {
  consentedAt?: Date | null;
  organizationId: string;
  problemId: string;
  prompt: string;
  user: { id: string };
}) {
  const [draft] = await Promise.all([
    db
      .insert(tables.onboardingDrafts)
      .values({
        brandProblemId: problemId,
        language: "en",
        organizationId,
        prompt,
        timeZone: "UTC",
        userId: user.id,
      })
      .returning()
      .then(foundRow),
    db
      .insert(tables.brandPeople)
      .values({ consentedAt, followedAt: new Date(), organizationId, userId: user.id })
      .returning()
      .then(foundRow),
  ]);

  return draft;
}
