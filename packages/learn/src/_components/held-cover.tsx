"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";
import { useLearnRoutes } from "../learn-context";
import { type CoverSubject } from "./cover";
import { CoverFrame } from "./cover-frame";
import { LimitMainLink, type NoticeLimit, needsAccount, useHasWayOn } from "./help-limit-notice";

/** What's next keeps its place while a cap holds it: `line` says when more comes back. */
export function HeldCover({
  limit,
  line,
  subject,
  title,
}: {
  limit: NoticeLimit;
  line: React.ReactNode;
  subject: CoverSubject;
  title: string;
}) {
  const t = useExtracted();
  const routes = useLearnRoutes();
  const hasWayOn = useHasWayOn();

  return (
    <CoverFrame line={line} subject={subject} title={title}>
      {hasWayOn(limit) && (
        <>
          {needsAccount(limit) && (
            <PendingLink
              className={buttonVariants({ size: "lg", variant: "outline" })}
              href={routes.signUp}
            >
              {t("Log in")}
            </PendingLink>
          )}
          <LimitMainLink limit={limit} size="lg" />
        </>
      )}
    </CoverFrame>
  );
}
