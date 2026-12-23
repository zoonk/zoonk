import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { readyOrMissing } from "@zoonk/dashboard/page/dashboard-answer";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** Only an admin brings tickets in. */
export async function TicketsLink() {
  const [t, { person }] = await Promise.all([
    getExtracted(),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return person.role === "member" ? null : (
    <LearnLink
      className={buttonVariants({ variant: "outline" })}
      href="/dashboard/problems/tickets"
    >
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {t("Add tickets")}
    </LearnLink>
  );
}
