"use client";

import { GivenIcon } from "@/components/given/given-icon";
import { NowCard, NowTitle } from "@/components/given/now-card";
import { OwnZoonkRow } from "@/components/given/own-zoonk-row";
import { MonthBars } from "@/components/path/month-bars";
import { StateMark } from "@/components/results/state-mark";
import { readWords } from "@/lib/laws";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import {
  CURRENT_ROW_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { formatTimeOfDay, formatWeekdayName } from "@zoonk/utils/date-format";
import { CalendarDaysIcon, EllipsisIcon, UserCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Row, TeamChildPage, TeamPage } from "./team-frame";
import { LEO, NINA, NOAH } from "./team-people";

/** Monday to Friday, as `Date` counts them. */
const WEEKDAYS = Array.from({ length: 5 }, (_, index) => index + 1);

function Week() {
  const locale = useAppLocale();
  const [first] = WEEKDAYS;

  return (
    <MonthBars
      bars={WEEKDAYS.map((weekday) => ({
        id: String(weekday),
        is: weekday === first ? "under" : "ahead",
        isCurrent: weekday === first,
        label: formatWeekdayName({ locale, weekday, width: "short" }),
      }))}
    />
  );
}

/** Day one: a few things in order, a person to meet, and the way to the rest. */
export function FirstDay() {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();
  const law = findLawCard("us-harassment-new-york");

  const items = [
    {
      at: "09:30",
      kind: "task" as const,
      state: "done" as const,
      title: t("Get your headset from {name}", { name: "Ruth" }),
    },
    { at: "10:00", kind: "training" as const, title: t("How we answer customers") },
    {
      at: "11:00",
      kind: "meeting" as const,
      state: "notYet" as const,
      title: t("Coffee together"),
      who: t("{name}, your buddy", { name: NINA.name }),
    },
    {
      at: "14:00",
      kind: "task" as const,
      title: t("Listen to three calls"),
      who: t("{name} checks", { name: NINA.name }),
    },
  ];

  return (
    <TeamPage at="today" person={NOAH} title={t("Welcome, {name}", { name: "Noah" })}>
      <Week />
      <div className="flex flex-col gap-6">
        <ListGroup>
          {items.map(({ at, kind, state, title, who }) => {
            const isNext = kind === "training";

            return (
              <ListRow
                aria-current={isNext ? "step" : undefined}
                className={isNext ? `items-center ${CURRENT_ROW_CLASS}` : "items-center"}
                key={at}
              >
                <span className="text-muted-foreground w-16 shrink-0 self-center font-mono text-xs tabular-nums">
                  {formatTimeOfDay({ locale, time: at })}
                </span>
                <ListRowIcon>
                  <GivenIcon isRequired={false} kind={kind} />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{title}</ListRowTitle>
                  {who && <ListRowDescription>{who}</ListRowDescription>}
                </ListRowContent>
                {state && <StateMark state={state} />}
                {isNext && <Button size="sm">{t("Start")}</Button>}
              </ListRow>
            );
          })}
        </ListGroup>
        <ListGroup>
          <Row icon={CalendarDaysIcon} opens>
            {t("Your first month")}
          </Row>
        </ListGroup>
      </div>
      <PageSection>
        <PageSectionTitle>
          {t({ description: "Over what somebody does after what's for today.", message: "Next" })}
        </PageSectionTitle>
        <ListGroup>
          <Row
            end={t("Jan 15")}
            lead={
              <ListRowIcon>
                <GivenIcon isRequired kind="training" />
              </ListRowIcon>
            }
            opens
          >
            {law && readWords(law.name, locale)}
          </Row>
        </ListGroup>
      </PageSection>
      <OwnZoonkRow />
    </TeamPage>
  );
}

const WEEKS = Array.from({ length: 4 }, (_, index) => index + 1);
const WEEK = 2;

function getWeekState(week: number) {
  if (week === WEEK) {
    return "under";
  }

  return week < WEEK ? "done" : "ahead";
}

/** One new person, seen by whoever leads them. */
export function NewHire() {
  const t = useExtracted("teamDemo");
  const name = "Noah";

  const theirs = [
    { kind: "task", state: "done", title: t("Get your headset from {name}", { name: "Ruth" }) },
    { kind: "training", state: "done", title: t("How we answer customers") },
    { kind: "task", state: "done", title: t("Listen to three calls") },
    { kind: "training", state: "started", title: t("Refunds after 30 days") },
  ] as const;

  return (
    <TeamChildPage
      actions={
        <Button
          aria-label={t("More")}
          edge="end"
          icon={<EllipsisIcon aria-hidden="true" />}
          size="icon-bar"
          variant="ghost"
        />
      }
      at="team"
      back={t("My team")}
      person={LEO}
      title={
        <span className="flex items-center gap-3">
          <PersonAvatar className="size-7" person={NOAH} />
          {t("{name}’s first month", { name })}
        </span>
      }
    >
      <MonthBars
        bars={WEEKS.map((week) => ({
          id: String(week),
          is: getWeekState(week),
          isCurrent: week === WEEK,
          label: t("Week {number}", { number: String(week) }),
        }))}
      />
      <NowCard action={<Button size="lg">{t("Read it")}</Button>}>
        <NowTitle>{t("{name} wants to show you a practice", { name })}</NowTitle>
        <span className="text-muted-foreground text-sm">{t("“Where is my order?”")}</span>
      </NowCard>
      <PageSection>
        <PageSectionTitle>{t("For you")}</PageSectionTitle>
        <ListGroup>
          <Row
            end={t("Fri")}
            lead={
              <ListRowIcon>
                <GivenIcon isRequired={false} kind="meeting" />
              </ListRowIcon>
            }
            mark={<StateMark state="notYet" />}
          >
            {t("Talk about the week")}
          </Row>
          <Row end={t("Jan 29")} icon={UserCheckIcon} sub={t("You say it, after the talk")}>
            {t("Ready for calls?")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("For {name}", { name })}</PageSectionTitle>
        <ListGroup>
          {theirs.map(({ kind, state, title }) => (
            <Row
              key={title}
              lead={
                <ListRowIcon>
                  <GivenIcon isRequired={false} kind={kind} />
                </ListRowIcon>
              }
              mark={<StateMark state={state} />}
            >
              {title}
            </Row>
          ))}
        </ListGroup>
      </PageSection>
      <ListGroup>
        <Row
          lead={
            <ListRowLeading>
              <PersonAvatar person={NINA} />
            </ListRowLeading>
          }
          opens
        >
          {t("{buddy} is {name}’s buddy", { buddy: "Nina", name })}
        </Row>
      </ListGroup>
    </TeamChildPage>
  );
}
