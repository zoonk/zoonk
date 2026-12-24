"use client";

import { resumePageAction } from "@/lib/page-actions";
import { usePageProgress } from "@/lib/use-page-progress";
import { GenerationFailureNotice } from "@zoonk/learn/generation/generation-wait";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import {
  COMPANY_PAGE_MARK_CLASS,
  CompanyPageInProgress,
} from "@zoonk/ui/patterns/company-page/company-page";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect } from "react";
import { noteWait } from "./arrives";
import { MakingSteps } from "./making-steps";

const CHECK_MS = 1500;
/** Longer than a page usually takes to start, so asking again finds only a start that was lost. */
const RESUME_MS = 20_000;

/** Far longer than any page takes to make. */
const GIVE_UP_MINUTES = 5;

/** The page's own shape, filling in until it can be read. */
export function PageArriving({
  bar,
  progress,
  siteRead,
  website,
}: {
  /** Who can see the page; nothing once it has an owner. */
  bar: React.ReactNode;
  progress: string;
  siteRead: boolean;
  website: string;
}) {
  const t = useExtracted();

  const wait = usePageProgress({
    active: true,
    intervalMs: CHECK_MS,
    progress,
    timeoutMs: GIVE_UP_MINUTES * MS_PER_MINUTE,
  });

  const isWaiting = wait.status === "polling";

  useEffect(noteWait, []);

  useEffect(() => {
    if (!isWaiting) {
      return;
    }

    const timer = setInterval(() => void safeAsync(resumePageAction), RESUME_MS);
    return () => clearInterval(timer);
  }, [isWaiting]);

  const tryAgain = () => {
    void safeAsync(resumePageAction);
    wait.restart();
  };

  return (
    <CompanyPageInProgress
      bar={bar}
      mark={<CompanyMark className={COMPANY_PAGE_MARK_CLASS} name={website} />}
      notice={
        !isWaiting && (
          <GenerationFailureNotice
            failure={wait.status === "failed" ? "connection" : "generation"}
            retry={tryAgain}
          />
        )
      }
      title={t("Making your academy")}
    >
      <MakingSteps now={siteRead ? "products" : "website"} website={website} />
    </CompanyPageInProgress>
  );
}
