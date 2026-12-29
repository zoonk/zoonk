"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useLearnerSite } from "../components/learn/learner-site";
import { Link } from "../i18n/navigation";
import { DRAFT_PARAM } from "../onboarding/start-params";

/** What they asked a company goes on at its own page; anything else, in the goal box. */
export function UnfinishedGoalLink({ draftId }: { draftId: string }) {
  const t = useExtracted();
  const { company } = useLearnerSite();

  const href: string = company ? `/ask/${draftId}` : `/start?${DRAFT_PARAM}=${draftId}`;

  return (
    <Link className={buttonVariants({ size: "sm", variant: "outline" })} href={href}>
      {t("Continue")}
    </Link>
  );
}
