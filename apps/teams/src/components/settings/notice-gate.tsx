"use client";

import { useChange } from "@/components/use-change";
import { markNoticeReadAction } from "@/lib/actions/company-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";

/** Ends the page they read once, and lets the course behind it open. */
export function NoticeRead({ company, version }: { company: string; version: string }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const router = useRouter();
  const { change, pending } = useChange();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton
          busy={pending}
          onClick={() =>
            change(() => markNoticeReadAction(company, { locale, version }), {
              onReady: () => router.refresh(),
              refusals: { changed: t("Your company just changed this page. Read it again.") },
            })
          }
        >
          {t({ description: "They read the page and go on to their course.", message: "Got it" })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
