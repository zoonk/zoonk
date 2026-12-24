import "server-only";
import { listOf, prisma } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { defineApprovedAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { switchLanguage } from "./manage";

/**
 * Offers the page in one more language, written from the company's website when it isn't yet. In the
 * dashboard an admin switches it on without a passkey; this is how a tool of theirs asks for it.
 */
export const addPageLanguage = defineApprovedAction({
  input: z.strictObject({ language: z.enum(SUPPORTED_LOCALES) }),
  passkey: "fromTools",
  async read({ organizationId }, { language }) {
    const [site, page] = await Promise.all([
      prisma.orm.public.BrandSite.where({ organizationId }).select("languages").first(),
      prisma.orm.public.BrandPage.where({ language, organizationId }).select("id").first(),
    ]);

    return page && listOf(site?.languages ?? null).includes(language)
      ? { problem: "languageAdded", status: "refused" }
      : { details: { isWritten: page !== null, language }, status: "ready" };
  },
  returnPath: DASHBOARD_PATHS.languages,
  role: "admin",
  async run(actor, { language }) {
    const { status } = await switchLanguage(actor, { language, on: true });
    return status === "saved" ? { status: "done" } : { problem: "gone", status: "refused" };
  },
});
