"use client";

import { forgetPrivatePage } from "@/lib/private-page-hint";
import { useLearnerSite } from "@zoonk/learner-web/components/learn/learner-site";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { logWarning } from "@zoonk/utils/logger";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent } from "react";

/**
 * The page just became theirs, while the browser signs in at its address and opens the dashboard. It
 * leaves only once this is drawn: Safari soon stops drawing a page that's leaving.
 */
export function PageIsYours({ href }: { href: string }) {
  const t = useExtracted();
  const { company } = useLearnerSite();
  const { leave, leaving } = useLeavePage();
  const openDashboard = useEffectEvent(() => leave(href));

  useEffect(() => {
    openDashboard();

    forgetPrivatePage().catch((error: unknown) => {
      logWarning("A claimed page is still marked private in this browser:", error);
    });
  }, []);

  return (
    <main
      className="bg-background duration-base flex min-h-dvh flex-col items-center justify-center gap-6 px-4 transition-opacity starting:opacity-0"
      role="status"
    >
      {company && (
        <span className="relative">
          <CompanyMark
            className="size-20"
            color={company.color}
            logo={company.logo}
            name={company.name}
          />
          <span className="bg-success text-background ring-background animate-pop absolute -inset-e-2 -bottom-2 flex size-8 items-center justify-center rounded-full ring-4">
            <CheckIcon aria-hidden="true" className="size-4.5" strokeWidth={3} />
          </span>
        </span>
      )}
      <h1 className="text-headline text-center text-balance">
        {t({
          description:
            "Said to the person who just took over their company's page, while their dashboard opens. “Yours” is that person's.",
          message: "This page is yours",
        })}
      </h1>
      {/* The room of the button, so nothing moves when Back restores this screen. */}
      <div className="min-h-control flex items-center">
        {leaving ? (
          <Spinner aria-label={t("Loading")} className="size-5" />
        ) : (
          <PendingLink className={buttonVariants({ size: "lg" })} href={href}>
            {t("Continue")}
          </PendingLink>
        )}
      </div>
    </main>
  );
}
