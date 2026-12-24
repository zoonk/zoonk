"use client";

import { useLawPlaceName } from "@/components/laws/law-words";
import { CoveredBar } from "@/components/required/covered";
import { LawIcon } from "@/components/required/law-icon";
import { LawLines } from "@/components/required/law-lines";
import { useNoCourseLabel } from "@/components/required/no-course";
import { useLawOften } from "@/components/required/use-rule-words";
import { StateMark } from "@/components/results/state-mark";
import { readWords } from "@/lib/laws";
import { LAW_LESSON_MINUTES, getWayTaught } from "@zoonk/core/requirements/course-hours";
import { findLawCard, hasLessons } from "@zoonk/core/requirements/requirements";
import { getLawDates } from "@zoonk/core/teams/required/law-dates";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListGroup, ListRowIcon, ListRowLeading } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PageTab, PageTabs, PageTabsGroup } from "@zoonk/learn/_components/page-tabs";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { CalendarIcon, DownloadIcon, EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ADDRESS, Row, TODAY, TeamChildPage, toId } from "./team-frame";
import { useLaws, useMainLaw } from "./team-local";
import { MAYA } from "./team-people";

function useRequiredTitle(): string {
  const t = useExtracted("teamDemo");

  return t({
    description: "The page of training a law or the company makes everybody do.",
    message: "Required",
  });
}

/** One of ours, with who takes it and how often, from its card. */
function LawRow({ cardId }: { cardId: string }) {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();
  const lawOften = useLawOften();
  const noCourse = useNoCourseLabel();
  const { place, taken } = useLaws();
  const card = findLawCard(cardId);

  if (!card) {
    return null;
  }

  const taught = getWayTaught(card, { place });

  const size =
    taught === "here"
      ? hasLessons(card) &&
        t({
          description: "Beside a course's name: how many lessons it has.",
          message: "{count, plural, one {# lesson} other {# lessons}}",
          values: { count: card.lessons.length },
        })
      : noCourse(taught);

  return (
    <Row
      end={taken.includes(cardId) ? <DoneMark /> : size}
      lead={
        <ListRowIcon>
          <LawIcon cardId={cardId} />
        </ListRowIcon>
      }
      opens
      sub={[readWords(card.who.people, locale), lawOften(getLawDates(card, { place }))]
        .filter(Boolean)
        .join(", ")}
    >
      {readWords(card.name, locale)}
    </Row>
  );
}

/** Mandatory training, already written: what the law asks here first, then what most companies add. */
export function RequiredLibrary() {
  const t = useExtracted("teamDemo");
  const { ordered, place, usual } = useLaws();
  const here = useLawPlaceName()(place);

  const groups = [
    { cards: ordered, title: t("What the law asks in {place}", { place: here }) },
    { cards: usual, title: t("Most companies add these") },
  ];

  return (
    <TeamChildPage at="required" back={useRequiredTitle()} person={MAYA} title={t("Add training")}>
      <PageTabsGroup>
        <PageTabs label={here}>
          <PageTab current href="#">
            {here}
          </PageTab>
          <PageTab current={false} href="#">
            {t("All places")}
          </PageTab>
        </PageTabs>
        <div className="flex flex-col gap-7">
          {groups.map(({ cards, title }) => (
            <PageSection key={title}>
              <PageSectionTitle>{title}</PageSectionTitle>
              <ListGroup>
                {cards.map((cardId) => (
                  <LawRow cardId={cardId} key={cardId} />
                ))}
              </ListGroup>
            </PageSection>
          ))}
        </div>
      </PageTabsGroup>
    </TeamChildPage>
  );
}

const TRAINED = { all: 148, done: 141 };

/** The day whoever still has it has it by. */
const DAY = "2027-01-15";

/** Who still has it, the first of them. */
const MISSING = ["Aisha Bello", "Carla Mendes", "Daniel Cho"];

/** One requirement: how many took it, what's the company's to do, who still has it, and what the law asks people to learn. */
export function RequiredCourse() {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();
  const card = useMainLaw();
  const { done } = useLaws();
  const back = useRequiredTitle();

  const toDay = (isoDate: string) => formatIsoDate({ isoDate, locale, role: "row", today: TODAY });
  const asks = card.asks.filter((ask) => !ask.for);
  const [change] = card.changes ?? [];

  return (
    <TeamChildPage
      actions={
        <>
          <Button icon={<DownloadIcon aria-hidden="true" />} size="bar" variant="outline">
            {t("Proof")}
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
      at="required"
      back={back}
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton>
              {t("{count, plural, one {Remind # person} other {Remind # people}}", {
                count: TRAINED.all - TRAINED.done,
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      person={MAYA}
      title={readWords(card.name, locale)}
    >
      {change && (
        <ListGroup>
          <Row icon={CalendarIcon} opens>
            {readWords(change.words, locale)}
          </Row>
        </ListGroup>
      )}
      <div className="flex flex-col gap-4">
        <BigQuantity>
          {t("{done} of {all} people", { all: String(TRAINED.all), done: String(TRAINED.done) })}
        </BigQuantity>
        <CoveredBar {...TRAINED} />
      </div>
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "Over what a law asks the company itself to do, such as writing its policy, which no course can.",
            message: "Yours to do",
          })}
        </PageSectionTitle>
        <ListGroup>
          {asks.map(
            (ask) =>
              ask.by === "company" && (
                <Row
                  end={ask.since && toDay(ask.since)}
                  key={ask.id}
                  mark={done.includes(ask.id) ? <DoneMark /> : <StateMark state="notYet" />}
                >
                  {readWords(ask.todo, locale)}
                </Row>
              ),
          )}
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Over the people who still have a training to take.",
            message: "Not yet",
          })}
        </PageSectionTitle>
        <ListGroup>
          {MISSING.map((name) => (
            <Row
              end={toDay(DAY)}
              key={name}
              lead={
                <ListRowLeading>
                  <PersonAvatar person={{ name }} />
                </ListRowLeading>
              }
              mark={<EllipsisIcon aria-hidden="true" className="size-4 shrink-0" />}
            >
              {name}
            </Row>
          ))}
        </ListGroup>
      </PageSection>
      <LawLines
        askIds={asks.map(({ id }) => id)}
        card={card}
        company={ADDRESS}
        lessons={card.lessons.map(({ title }, index) => ({
          id: toId(index),
          minutes: LAW_LESSON_MINUTES,
          title: readWords(title, locale),
        }))}
      />
    </TeamChildPage>
  );
}
