"use client";

import {
  CURRENT_ROW_CLASS,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { capitalizeFirst } from "@zoonk/utils/string";
import { PenLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLearnerSite } from "../components/learn/learner-site";
import { DRAFT_PARAM } from "../onboarding/start-params";

export type UnfinishedGoal = { draftId: string; prompt: string };

/** A goal someone typed and left before it was set up, which goes on in the goal box. */
export function UnfinishedGoalRow({
  goal: { draftId, prompt },
  leads,
}: {
  goal: UnfinishedGoal;
  /** With nothing to study, it leads the page, highlighted as a list's current row is. */
  leads: boolean;
}) {
  const t = useExtracted();
  const { company } = useLearnerSite();

  // Only zoonk.com has the box it goes on in.
  if (company) {
    return null;
  }

  return (
    <section aria-label={t("A goal you started")}>
      <ListRowLink
        className={leads ? CURRENT_ROW_CLASS : undefined}
        href={`/start?${DRAFT_PARAM}=${draftId}`}
      >
        <ListRowLeading>
          <ListRowIcon>
            <PenLineIcon />
          </ListRowIcon>
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle className="line-clamp-2">{capitalizeFirst(prompt)}</ListRowTitle>
          <ListRowDescription>{t("You didn’t finish setting this up.")}</ListRowDescription>
        </ListRowContent>
      </ListRowLink>
    </section>
  );
}
