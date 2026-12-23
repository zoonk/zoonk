"use client";

import {
  COMPANY_SEES,
  type CompanySees,
  ONLY_PERSON_SEES,
  type OnlyPersonSees,
} from "@zoonk/core/teams/what-company-sees";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import {
  AwardIcon,
  BookOpenIcon,
  CalendarCheckIcon,
  CircleCheckBigIcon,
  ClockIcon,
  EyeIcon,
  LockIcon,
  type LucideIcon,
  MessageCircleQuestionIcon,
  MessagesSquareIcon,
  PhoneIcon,
  PlusIcon,
  ShieldCheckIcon,
  TargetIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { Face } from "./brand-frame";
import { FINCH_HOME, LEO, Mark, NINA, PageHead, Row, type RowIcon, TeamPage } from "./team-frame";

/** What a lead sees about one person: everything on the list, and nothing else. */
export function PersonPage() {
  const t = useExtracted("teamDemo");

  return (
    <TeamPage current="team" person={LEO}>
      <PageHead
        back={t("My team")}
        end={
          <Button size="bar" variant="outline">
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            {t({ description: "Gives a person a course.", message: "Give" })}
          </Button>
        }
      >
        <span className="flex items-center gap-4">
          <Face className="size-11 text-sm" name={NINA.name} />
          {NINA.name}
        </span>
      </PageHead>
      <PageSection>
        <PageSectionTitle>
          {t({ description: "Over the courses a company gave one person.", message: "Given" })}
        </PageSectionTitle>
        <ListGroup>
          <Row end={t("by Jan 15")} icon={ShieldCheckIcon} tail={null}>
            {t("Harassment at work")}
          </Row>
          <Row end={t("passed Jan 5")} icon={BookOpenIcon} tail={<Mark done />}>
            {t("Refunds after 30 days")}
          </Row>
          <Row end={t("finished Nov 12")} icon={BookOpenIcon} tail={<Mark done />}>
            {t("How we answer customers")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("The call {name} picked for you", { name: "Nina" })}</PageSectionTitle>
        <ListGroup>
          <Row end={t("{count} min", { count: "4" })} icon={PhoneIcon}>
            {t("The sofa arrived torn")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("Certificates")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("until Sep 2028")} icon={AwardIcon}>
            {t("First aid")}
          </Row>
        </ListGroup>
      </PageSection>
      <ListGroup>
        <Row icon={LockIcon} tail={null}>
          {t("Her wrong answers and other calls stay hers")}
        </Row>
      </ListGroup>
    </TeamPage>
  );
}

function SeenList({
  icon: Icon,
  rows,
  title,
}: {
  icon: LucideIcon;
  rows: readonly { icon: RowIcon; words: string }[];
  title: string;
}) {
  return (
    <PageSection>
      <span className="flex items-center gap-2">
        <Icon aria-hidden="true" className="size-5" />
        <PageSectionTitle className="text-base!">{title}</PageSectionTitle>
      </span>
      <ListGroup>
        {rows.map(({ icon, words }) => (
          <Row icon={icon} key={words} tail={null}>
            {words}
          </Row>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** What a person reads before their first course. */
export function WhatTheySee() {
  const t = useExtracted("teamDemo");

  const company: Record<CompanySees, { icon: RowIcon; words: string }> = {
    given: {
      icon: CalendarCheckIcon,
      words: t("What they gave you, the day you start and the day you finish"),
    },
    minutes: { icon: ClockIcon, words: t("Paid minutes, the same for everyone who finishes") },
    proof: { icon: AwardIcon, words: t("Signatures and certificates they asked for") },
    sent: { icon: SendIcon, words: t("A question you send, or a practice you pick to show") },
    teamLevel: { icon: UsersIcon, words: t("How five people or more are doing, never who") },
    tests: {
      icon: CircleCheckBigIcon,
      words: t("“Passed” or “not yet”, when they call it a test"),
    },
  };

  const person: Record<OnlyPersonSees, { icon: RowIcon; words: string }> = {
    answers: { icon: BookOpenIcon, words: t("Your answers, and what you got wrong") },
    ownLearning: { icon: TargetIcon, words: t("What you learn for yourself") },
    practice: { icon: MessagesSquareIcon, words: t("Everything you said in practice") },
    questions: { icon: MessageCircleQuestionIcon, words: t("What you ask the app") },
  };

  return (
    <TeamPage current="today" person={NINA}>
      <PageHead back={NINA.name}>{t("What {name} sees", { name: FINCH_HOME.name })}</PageHead>
      <SeenList icon={EyeIcon} rows={COMPANY_SEES.map((id) => company[id])} title={t("They see")} />
      <SeenList
        icon={LockIcon}
        rows={ONLY_PERSON_SEES.map((id) => person[id])}
        title={t("Only you")}
      />
    </TeamPage>
  );
}
