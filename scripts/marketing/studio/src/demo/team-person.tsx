"use client";

import { GivenIcon } from "@/components/given/given-icon";
import { StateMark } from "@/components/results/state-mark";
import { readWords } from "@/lib/laws";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type WorkState } from "@zoonk/core/teams/results/_utils/work-state";
import { ListGroup, ListRowIcon } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { AwardIcon, EllipsisIcon, EyeOffIcon, MessagesSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Row, TeamChildPage } from "./team-frame";
import { LEO, NINA } from "./team-people";

/** What a lead sees about one person: everything on the list, and nothing else. */
export function PersonPage() {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();
  const law = findLawCard("us-harassment-new-york");

  const works: { day: string; isRequired: boolean; name: string; state: WorkState }[] = [
    {
      day: t("by Jan 15"),
      isRequired: true,
      name: law ? readWords(law.name, locale) : "",
      state: "started",
    },
    { day: t("passed Dec 18"), isRequired: false, name: t("Refunds after 30 days"), state: "done" },
    {
      day: t("finished Nov 12"),
      isRequired: false,
      name: t("How we answer customers"),
      state: "done",
    },
  ];

  return (
    <TeamChildPage
      actions={
        <>
          <Button size="bar" variant="outline">
            {t("Give a course")}
          </Button>
          <Button
            aria-label={t("More")}
            edge="end"
            icon={<EllipsisIcon aria-hidden="true" />}
            size="icon-bar"
            variant="ghost"
          />
        </>
      }
      at="team"
      back={t("My team")}
      person={LEO}
      subtitle={t({ description: "A team that answers customers.", message: "Support" })}
      title={
        <span className="flex items-center gap-3">
          <PersonAvatar className="size-7" person={NINA} />
          {NINA.name}
        </span>
      }
    >
      <PageSection>
        <PageSectionTitle>
          {t({ description: "Over the courses a company gave one person.", message: "Given" })}
        </PageSectionTitle>
        <ListGroup>
          {works.map(({ day, isRequired, name, state }) => (
            <Row
              end={
                <>
                  {day}
                  <StateMark state={state} />
                </>
              }
              key={name}
              lead={
                <ListRowIcon>
                  <GivenIcon isRequired={isRequired} kind="training" />
                </ListRowIcon>
              }
            >
              {name}
            </Row>
          ))}
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("What {name} picked for you", { name: "Nina" })}</PageSectionTitle>
        <ListGroup>
          <Row icon={MessagesSquareIcon} opens>
            {t("The sofa arrived torn")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("Certificates")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("until Sep 2028")} icon={AwardIcon} opens>
            {t("First aid")}
          </Row>
        </ListGroup>
      </PageSection>
      <p className="text-muted-foreground flex items-center gap-3 text-sm">
        <EyeOffIcon aria-hidden="true" className="size-4 shrink-0" />
        {t("Only {name} sees the wrong answers and the other practices", { name: "Nina" })}
      </p>
    </TeamChildPage>
  );
}
