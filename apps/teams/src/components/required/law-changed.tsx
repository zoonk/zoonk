"use client";

import { readWords } from "@/lib/read-words";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type seeLawChange } from "@zoonk/core/teams/required/law-changes";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { BellIcon, type LucideIcon, PenLineIcon, RefreshCwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { DutyRows } from "./duties";
import { OfficialPages } from "./official-pages";
import { TellChange } from "./tell-change";

type Change = z.output<typeof seeLawChange.output>;

function useChanges({ cardId, changes }: Pick<Change, "cardId" | "changes">) {
  const card = findLawCard(cardId);

  return changes.flatMap(
    ({ since }) => card?.changes?.filter((change) => change.since === since) ?? [],
  );
}

export function useChangeTitle({
  title,
  ...change
}: Pick<Change, "cardId" | "changes" | "title">): string {
  const locale = useAppLocale();
  const [first] = useChanges(change);
  return first ? readWords(first.words, locale) : title;
}

export function ChangeMeans(change: Pick<Change, "cardId" | "changes">) {
  const locale = useAppLocale();
  const [first] = useChanges(change);
  return first && readWords(first.means, locale);
}

type Line = { day?: string; icon: LucideIcon; what: string };

function useOurLines(change: Change): Line[] {
  const t = useExtracted();
  const locale = useAppLocale();

  return [
    ...useChanges(change).flatMap(({ weDo }) =>
      weDo ? [{ icon: PenLineIcon, what: readWords(weDo, locale) }] : [],
    ),
    ...(change.hasNews
      ? [
          {
            icon: RefreshCwIcon,
            what: t({
              description:
                "A step after a law changed: people who took the course before read what's new in it.",
              message: "Whoever took it before reads what’s new",
            }),
          },
        ]
      : []),
    ...change.changes.flatMap(({ hearBy }) =>
      hearBy
        ? [
            {
              day: hearBy,
              icon: BellIcon,
              what: t({
                description:
                  "A step before a law changes. The day beside it is the last one to tell people.",
                message: "Everybody has heard about it",
              }),
            },
          ]
        : [],
    ),
  ];
}

function OurLines({ change }: { change: Change }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const lines = useOurLines(change);

  return (
    lines.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "On the page of a law that changes, over what Zoonk already does about it. Beside “Yours to do”.",
            message: "We do this",
          })}
        </PageSectionTitle>
        <ListGroup>
          {lines.map(({ day, icon: Icon, what }) => (
            <ListRow className="items-center" key={what}>
              <ListRowIcon>
                <Icon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{what}</ListRowTitle>
              </ListRowContent>
              {day && (
                <ListRowTrailing>
                  {formatIsoDate({ isoDate: day, locale, role: "row", today: day })}
                </ListRowTrailing>
              )}
            </ListRow>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}

export function LawChanged({
  change,
  company,
  trainingId,
}: {
  change: Change;
  company: string;
  trainingId: string;
}) {
  const t = useExtracted();
  const today = useIsoToday();
  const card = findLawCard(change.cardId);
  const duties = change.changes.flatMap((one) => one.duties);

  return (
    card && (
      <>
        {duties.length > 0 && (
          <PageSection>
            <PageSectionTitle>
              {t({
                description:
                  "On the page of a training a law asks for, over what the company itself has to do, such as a poster to hang.",
                message: "Your part",
              })}
            </PageSectionTitle>
            <ListGroup>
              <DutyRows
                card={card}
                company={company}
                duties={duties}
                textIds={change.textIds}
                today={today}
                trainingId={trainingId}
              />
            </ListGroup>
          </PageSection>
        )}
        <OurLines change={change} />
        <OfficialPages card={card} />
        {change.hasNews && (
          <TellChange company={company} people={change.people} trainingId={trainingId} />
        )}
      </>
    )
  );
}
