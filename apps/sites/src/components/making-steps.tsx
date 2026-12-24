"use client";

import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { CompanyPageStep } from "@zoonk/ui/patterns/company-page/company-page";
import { useExtracted } from "next-intl";

const STAGES = ["website", "products", "courses"] as const;
type Stage = (typeof STAGES)[number];

/** What a page being made has, and the one being made now. */
export function MakingSteps({ now, website }: { now: Stage; website: string }) {
  const t = useExtracted();

  const labels: Record<Stage, string> = {
    courses: t("Your first courses"),
    products: t("Your products"),
    website,
  };

  return STAGES.map((stage, index) => (
    <CompanyPageStep
      current={stage === now}
      key={stage}
      mark={index < STAGES.indexOf(now) ? <DoneMark className="size-5" /> : undefined}
    >
      {labels[stage]}
    </CompanyPageStep>
  ));
}
