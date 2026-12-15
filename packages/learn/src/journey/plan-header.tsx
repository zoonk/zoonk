"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { PageHeader, PageHeaderContent, PageSubtitle, PageTitle } from "../_components/page";
import { TITLE_ROW_CLASS } from "../_components/title-row";
import { PLAN_TITLE_ID } from "../plan/plan-context";

export function PlanHeader({
  children,
  subtitle,
}: {
  children: React.ReactNode;
  subtitle?: React.ReactNode;
}) {
  const t = useExtracted();

  return (
    <PageHeader>
      <PageHeaderContent className="w-full">
        <div className={cn(TITLE_ROW_CLASS, "items-start gap-y-2")}>
          <PageTitle className="outline-none" id={PLAN_TITLE_ID} tabIndex={-1}>
            {t("Plan")}
          </PageTitle>

          <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{children}</div>
        </div>
        {subtitle && <PageSubtitle>{subtitle}</PageSubtitle>}
      </PageHeaderContent>
    </PageHeader>
  );
}
