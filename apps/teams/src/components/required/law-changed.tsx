import { readWords } from "@/lib/laws";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type seeLawChange } from "@zoonk/core/teams/required/law-changes";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { BellIcon, type LucideIcon, PenLineIcon, RefreshCwIcon, ScaleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { TellChange } from "./tell-change";

type Change = z.output<typeof seeLawChange.output>;

/** What changes and from when, in the law's own page's words. Its training's name when nothing does. */
export function useChangeTitle({
  cardId,
  changes: [first],
  title,
}: Pick<Change, "cardId" | "changes" | "title">): string {
  const locale = useAppLocale();
  const change = findLawCard(cardId)?.changes?.find(({ since }) => since === first?.since);
  return change ? readWords(change.words, locale) : title;
}

type Line = {
  /** Null: whenever they press the button. */
  day: string | null;
  icon: LucideIcon;
  what: string;
};

function useLines({ cardId, changes, hasNews }: Change): Line[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const card = findLawCard(cardId);

  const news: Line[] = hasNews
    ? [
        {
          day: null,
          icon: RefreshCwIcon,
          what: t({
            description:
              "A step after a law changed: people who took the course before read what's new in it.",
            message: "Whoever took it before reads what’s new",
          }),
        },
      ]
    : [];

  return [
    ...news,
    ...changes.flatMap(({ askIds, hearBy, since }) => [
      ...(hearBy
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
        : []),
      ...askIds.flatMap((id) => {
        const ask = card?.asks.find((line) => line.id === id);
        return ask ? [{ day: since, icon: PenLineIcon, what: readWords(ask.words, locale) }] : [];
      }),
    ]),
  ];
}

/** A law changed: what, for whom and by when. Nothing changes before somebody reads this. */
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
  const locale = useAppLocale();
  const lines = useLines(change);
  const card = findLawCard(change.cardId);

  return (
    <>
      <ListGroup>
        {lines.map(({ day, icon: Icon, what }) => (
          <ListRow className="items-center" key={what}>
            <ListRowLeading className="text-muted-foreground w-14 justify-start font-mono text-xs">
              {day
                ? formatIsoDate({ isoDate: day, locale, role: "row", today: day })
                : t({ description: "When something can be done: right away.", message: "Now" })}
            </ListRowLeading>
            <ListRowIcon>
              <Icon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{what}</ListRowTitle>
            </ListRowContent>
            {change.people > 0 && (
              <ListRowTrailing>
                {t("{count, plural, one {# person} other {# people}}", { count: change.people })}
              </ListRowTrailing>
            )}
          </ListRow>
        ))}
      </ListGroup>
      {card && (
        <ListGroup>
          {card.texts.map(({ id, name, readOn, url }) => (
            <a
              className="hover:bg-muted/50 flex min-h-11 items-center gap-3 rounded-lg"
              href={url}
              key={id}
              rel="noreferrer"
              target="_blank"
            >
              <ListRowIcon>
                <ScaleIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>
                {t({
                  description: "Beside a law's official text. {day} is a date.",
                  message: "Read {day}",
                  values: { day: formatIsoDate({ isoDate: readOn, locale, today: readOn }) },
                })}
              </ListRowTrailing>
              <RowChevron />
            </a>
          ))}
        </ListGroup>
      )}
      {change.hasNews && <TellChange company={company} trainingId={trainingId} />}
    </>
  );
}
