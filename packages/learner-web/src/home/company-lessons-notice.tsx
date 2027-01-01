"use client";

import {
  NoticeCard,
  NoticeCardContent,
  NoticeCardTitle,
} from "@zoonk/learn/_components/notice-card";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { LessonsBack } from "../company/lessons-back";
import { useLearnerSite } from "../components/learn/learner-site";
import { useFrameLearner } from "../components/learner/learner-seed-provider";

/** A company's own site says it on a page of its own first, so this is for its plans studied at Zoonk. */
export function CompanyLessonsNotice({ goalId }: { goalId: string }) {
  const site = useLearnerSite();
  const learner = useFrameLearner();
  const formatDate = useFormatMomentDate();
  const goals = learner.status === "ready" ? learner.summary.goals : [];
  const company = goals.find((goal) => goal.id === goalId)?.company;

  if (site.company || !company?.lessonsBackAt) {
    return null;
  }

  return (
    <NoticeCard className="items-center" data-slot="company-lessons-notice">
      <CompanyMark
        className="size-7"
        color={company.color}
        logo={company.logo}
        name={company.name}
      />
      <NoticeCardContent>
        <NoticeCardTitle>
          <LessonsBack
            company={company.name}
            date={formatDate(new Date(company.lessonsBackAt), "sentence", { year: "never" })}
          />
        </NoticeCardTitle>
      </NoticeCardContent>
    </NoticeCard>
  );
}
