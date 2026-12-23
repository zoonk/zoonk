import { prisma } from "@zoonk/db";
import { writeSeedLibrary } from "@zoonk/db/prisma/seed";
import { clearLeftOpenLiveCalls, resetGuestSpend } from "@zoonk/testing/fixtures/usage";
import { getAiOrganization } from "./fixtures/orgs";

/**
 * Seeds the shared Library catalog before Main's E2E build prerenders it and before each app's tests run.
 * Persona specs clone their own learners on demand (`seedPersonaCopy`), so E2E skips seeding the
 * full demo learner roster.
 */
export async function prepareE2EData(): Promise<void> {
  await writeSeedLibrary(prisma);

  await Promise.all([getAiOrganization(), resetGuestSpend(), clearLeftOpenLiveCalls()]);
}
