"use client";

import { getNewPlanPath } from "@/lib/school-paths";
import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardTitle,
} from "@zoonk/learn/_components/notice-card";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type PlanView } from "./plan-parts";

/** How they changed this class before, for another one of theirs, a press away from being this one's too. */
export function OwnVersion({
  view: { draft, page, schoolClass },
}: {
  view: Pick<PlanView, "draft" | "page" | "schoolClass">;
}) {
  const t = useExtracted();
  const { own } = page;

  if (!draft || !own) {
    return null;
  }

  const { gradeKey, itemId, time } = draft;

  return (
    <NoticeCard>
      <PencilIcon aria-hidden="true" />
      <NoticeCardContent>
        <NoticeCardTitle>
          {t({
            description:
              "A teacher changed this class plan before, for another class. {name} is that class, such as 6A.",
            message: "Your version, from {name}",
            values: { name: own.className },
          })}
        </NoticeCardTitle>
        <NoticeCardActions>
          <LearnLink
            className={buttonVariants({ variant: own.isUsed ? "outline" : "default" })}
            href={getNewPlanPath({
              day: time?.day,
              gradeKey,
              itemId,
              slot: time?.slot,
              subjectId: schoolClass.classSubjectId,
              versionId: own.isUsed ? null : own.versionId,
            })}
          >
            {own.isUsed ? t("Use the original") : t("Use it")}
          </LearnLink>
        </NoticeCardActions>
      </NoticeCardContent>
    </NoticeCard>
  );
}
