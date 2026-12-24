import "server-only";
import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import {
  type PracticeStop,
  writePracticeSituation,
} from "@zoonk/ai/tasks/practice/write-practice-situation";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toWorkKey } from "../brands/billing/_utils/bill-amounts";
import { lockBill } from "../brands/billing/_utils/lock-bill";
import { settleHoldInWrite } from "../brands/billing/holds";
import { defineTeamsChange } from "../teams/access/define-teams-capability";
import { runTeamsCapability } from "../teams/access/run-teams-capability";
import { type TeamsAnswer, refuse } from "../teams/access/teams-answer";
import { holdForCompany } from "../teams/money/hold-for-company";
import { HOLD_REASONS } from "./_utils/hold-reasons";

const MAX_WORDS = 1000;

export const companySituationInput = z.strictObject({
  description: z.string().trim().min(1).max(MAX_WORDS),
  /** Made by the device, so a press sent twice pays for one. */
  requestId: uuidSchema(),
});

/** Sets the money aside before a word is written. For `makeSituation` alone. */
export const claimSituation = defineTeamsChange({
  input: companySituationInput.pick({ requestId: true }),
  name: "claimSituation",
  needs: "writes",
  output: z.object({
    holdId: uuidSchema(),
    houseWords: z.object({ avoids: z.array(z.string()), uses: z.array(z.string()) }),
    language: z.string(),
    userId: uuidSchema(),
  }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { requestId }) => {
    const { organizationId, userId } = actor;
    await lockBill(tx, organizationId);
    const workKey = toWorkKey("practice", `chat:${requestId}`);

    // Settled or not: a request already heard never writes a second time.
    if (await tx.brandHold.findUnique({ where: { workKey } })) {
      return refuse("busy");
    }

    const company = await db.teamsCompany.findFirst();

    const held = await holdForCompany(tx, {
      id: requestId,
      now,
      organizationId,
      userId,
      what: "chat",
    });

    if (held.status !== "held") {
      return refuse(HOLD_REASONS[held.status]);
    }

    return {
      after: null,
      before: null,
      output: {
        holdId: held.holdId,
        houseWords: { avoids: company?.wordsItAvoids ?? [], uses: company?.wordsItUses ?? [] },
        language: company?.languages[0] ?? "en",
        userId,
      },
    };
  },
  tool: false,
});

/** Keeps the page as a draft, or nothing when there's none, and gives back what wasn't spent. */
export const keepSituation = defineTeamsChange({
  input: z.strictObject({
    holdId: uuidSchema(),
    language: z.string(),
    page: practicePageSchema.nullable(),
  }),
  name: "keepSituation",
  needs: "writes",
  output: z.object({ situationId: uuidSchema().nullable() }),
  reach: "company",
  run: async ({ actor, db, tx }, { holdId, language, page }) => {
    await lockBill(tx, actor.organizationId);
    const hold = await tx.brandHold.findUnique({ where: { id: holdId } });

    // Only the claim that set the money aside keeps a page, once.
    if (hold?.organizationId !== actor.organizationId || hold.settledAt) {
      return refuse("notHeld");
    }

    await settleHoldInWrite(tx, holdId);

    if (!page) {
      return { after: null, before: null, output: { situationId: null } };
    }

    const made = await db.teamsSituation.create({
      data: { channels: ["phone", "chat"], isOpen: false, language, page, title: page.title },
    });

    return {
      aboutId: made.id,
      after: { title: page.title },
      before: null,
      output: { situationId: made.id },
    };
  },
  tool: false,
});

/**
 * "Our team should be ready for…": turns a sentence into a draft, which has to pass its own test before anybody
 * gets it. `stop` says why there's none, such as a layoff, which is never made up from a sentence.
 */
export async function makeSituation({
  company,
  description,
  requestId,
}: z.output<typeof companySituationInput> & { company: string }): Promise<
  TeamsAnswer<{ situationId: string | null; stop: PracticeStop | null }>
> {
  const claimed = await runTeamsCapability({
    capability: claimSituation,
    company,
    sent: { requestId },
  });

  if (claimed.status !== "ready") {
    return claimed;
  }

  const { holdId, houseWords, language, userId } = claimSituation.output.parse(claimed.data);

  const keep = (page: z.output<typeof practicePageSchema> | null) =>
    runTeamsCapability({ capability: keepSituation, company, sent: { holdId, language, page } });

  const { data } = await writePracticeSituation({
    analytics: { contentScope: "personal", distinctId: userId, holdId },
    description,
    houseWords,
    language,
  }).catch(async (error: unknown) => {
    await keep(null);
    throw error;
  });

  const kept = await keep(data.page);

  return kept.status === "ready"
    ? { data: { ...keepSituation.output.parse(kept.data), stop: data.stop }, status: "ready" }
    : kept;
}
