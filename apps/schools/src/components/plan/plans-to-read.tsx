"use client";

import { showNearDay } from "@/lib/school-clock";
import { getPlanPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

type PlanToRead = {
  className: string;
  day: string;
  id: string;
  subjectKey: string;
  teacher: string | null;
  title: string;
};

function PlanToReadRow({ plan, today }: { plan: PlanToRead; today: string }) {
  const locale = useAppLocale();
  const { className, day, id, subjectKey, teacher, title } = plan;

  return (
    <li>
      <ListRowLink href={getPlanPath(id)}>
        <ListRowLeading>
          <SubjectGlyph subject={getSchoolSubject(subjectKey)} />
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
            {teacher && <ListRowDescription>{teacher}</ListRowDescription>}
          </ListRowContent>
          <ListRowTrailing className="font-sans">
            <span>{className}</span>
            <span className="inline-block first-letter:uppercase">
              {showNearDay({ day, locale, today })}
            </span>
          </ListRowTrailing>
        </ListRowBody>
      </ListRowLink>
    </li>
  );
}

/** What teachers sent, the soonest class first. */
export function PlansToRead({ plans, today }: { plans: readonly PlanToRead[]; today: string }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Plans to read")}</PageSectionTitle>
      <ListGroup as="ul">
        {plans.map((plan) => (
          <PlanToReadRow key={plan.id} plan={plan} today={today} />
        ))}
      </ListGroup>
    </PageSection>
  );
}
