import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { getString } from "@zoonk/utils/json";
import { passkeyFixture } from "../../../packages/auth/src/passkeys/_test-utils/passkey-authenticator";
import { prisma } from "../../../packages/db/src/index";
import { openShop } from "./_test-utils/shop";

const ASK_BY_TOOL = fileURLToPath(new URL("_test-utils/ask-by-tool.mts", import.meta.url));

const CORE_IMPORTS = new URL("../../../scripts/dev/register-core-imports.mts", import.meta.url)
  .href;

/** The link `ask_for_team` answers an AI that asks to give a course to a team. */
async function askToGive({
  baseURL,
  group,
  organizationId,
  trainingId,
  userId,
}: {
  baseURL: string | undefined;
  group: string;
  organizationId: string;
  trainingId: string;
  userId: string;
}): Promise<string> {
  const { id: groupId } = await prisma.teamsGroup.findFirstOrThrow({
    where: { name: group, organizationId },
  });

  const input = {
    give: { to: { groupIds: [groupId], kind: "teams" }, what: { kind: "training", trainingId } },
    reason: "Two people hurt their back this month.",
    requestKey: randomUUID(),
  };

  const { stdout } = await promisify(execFile)(
    process.execPath,
    [
      "--conditions=react-server",
      "--import=tsx",
      `--import=${CORE_IMPORTS}`,
      ASK_BY_TOOL,
      organizationId,
      userId,
      JSON.stringify(input),
    ],
    { env: { ...process.env, TEAMS_APP_URL: baseURL } },
  );

  const answer: unknown = JSON.parse(stdout.trim().split("\n").at(-1) ?? "{}");
  return getString(answer, "approveAt") ?? "";
}

/** A browser whose device holds a passkey this person already has, as a phone's screen lock does. */
async function holdPasskey(page: Page, userId: string): Promise<void> {
  const [client, key] = await Promise.all([
    page.context().newCDPSession(page),
    passkeyFixture(userId),
  ]);

  await client.send("WebAuthn.enable");

  const { authenticatorId } = await client.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      automaticPresenceSimulation: true,
      hasUserVerification: true,
      isUserVerified: true,
      protocol: "ctap2",
      transport: "internal",
    },
  });

  await client.send("WebAuthn.addCredential", {
    authenticatorId,
    credential: {
      credentialId: Buffer.from(key.id, "base64url").toString("base64"),
      isResidentCredential: false,
      privateKey: key.privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
      rpId: "localhost",
      signCount: 1,
    },
  });
}

test("the link an AI gives opens what it asked for, signed out too, and a passkey there says yes", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext();
  const shop = await openShop({ baseURL, lead: context, worker: phone });
  const { company, group, trainingId } = shop;

  const { organizationId } = await prisma.teamsCompany.findFirstOrThrow({
    where: { address: company },
  });

  const lead = await prisma.teamsPerson.findFirstOrThrow({
    where: { groups: { some: { leads: true } }, organizationId },
  });

  const userId = lead.userId ?? "";

  await Promise.all([
    prisma.teamsCompany.updateMany({ data: { aiProposes: true }, where: { organizationId } }),
    prisma.teamsPerson.updateMany({ data: { role: "runs" }, where: { id: lead.id } }),
  ]);

  const approveAt = await askToGive({ baseURL, group, organizationId, trainingId, userId });
  const { pathname } = new URL(approveAt);

  const stranger = await browser.newContext();
  const signedOut = await stranger.newPage();
  await signedOut.goto(approveAt);

  await expect(signedOut.getByRole("link", { name: "Continue" })).toHaveAttribute(
    "href",
    `/login?next=${encodeURIComponent(pathname)}`,
  );

  await holdPasskey(page, userId);
  await page.goto(approveAt);

  await expect(page.getByRole("heading", { name: "Safe lifting" })).toBeVisible();
  await expect(page.getByText("Two people hurt their back this month.")).toBeVisible();

  await page.getByRole("button", { name: "Approve" }).click();
  await page.waitForURL(`**/c/${company}/courses`);

  await expect(prisma.teamsWork.count({ where: { organizationId } })).resolves.toBe(2);
});
