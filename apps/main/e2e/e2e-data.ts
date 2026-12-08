import { prisma } from "@zoonk/db";
import { writeSeedLibrary } from "@zoonk/db/prisma/seed";
import { getAiOrganization } from "@zoonk/e2e/fixtures/orgs";
import { clearLeftOpenLiveCalls, resetGuestSpend } from "@zoonk/testing/fixtures/usage";

/**
 * Seeds the shared Library catalog before the E2E build prerenders it and before tests run.
 * Persona specs clone their own learners on demand (`seedPersonaCopy`), so E2E skips seeding the
 * full demo learner roster.
 */
export async function prepareE2EData(): Promise<void> {
  await writeSeedLibrary(prisma);

  await Promise.all([getAiOrganization(), resetGuestSpend(), clearLeftOpenLiveCalls()]);
}
