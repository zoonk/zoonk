"use client";

import { forgetPrivatePage } from "@/lib/private-page-hint";
import { useLearnerSite } from "@zoonk/learner-web/components/learn/learner-site";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { cn } from "@zoonk/ui/lib/utils";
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
    <div
      className={cn(
        "bg-background duration-base flex min-h-dvh flex-col px-(--page-gutter) transition-opacity starting:opacity-0",
        FRAME_GUTTER_CLASS,
      )}
    >
      <main className="flex flex-1 flex-col items-center justify-center gap-6" role="status">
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
        <div className="min-h-control flex items-center">
          {leaving && <Spinner aria-label={t("Loading")} className="size-5" />}
        </div>
      </main>

      {/* It opens the dashboard by itself; Back restores this screen, which then needs a way on. */}
      {!leaving && (
        <BottomBar>
          <BottomBarActions>
            <EnterButton className="grow lg:grow-0" onClick={() => leave(href)}>
              {t("Continue")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      )}
    </div>
  );
}
