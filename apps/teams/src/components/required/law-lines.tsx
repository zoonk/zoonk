import { useConditionWords } from "@/components/laws/law-words";
import { listLessons } from "@/components/laws/list-lessons";
import { readWords } from "@/lib/read-words";
import { getLawLessonPath, getRequirementPath } from "@/lib/required-paths";
import { findLawCourse } from "@zoonk/core/requirements/course-hours";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type Place } from "@zoonk/core/requirements/where";
import { type OurLesson } from "@zoonk/core/teams/try/our-lessons";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowNumber,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

type Ask = LawCard["asks"][number];

type Line = {
  detail?: string;
  href: string | null;
  key: string;
  /** The lesson's, from 1, on the first line about it. Undefined where no lesson of ours stands behind it. */
  number?: number | null;
  title: string;
};

function LawLine({ line: { detail, href, number, title }, note }: { line: Line; note?: string }) {
  const inside = (
    <>
      {number !== undefined && <ListRowNumber>{number}</ListRowNumber>}
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {detail && <ListRowDescription>{detail}</ListRowDescription>}
      </ListRowContent>
    </>
  );

  return href ? (
    <ListRowLink href={href}>{inside}</ListRowLink>
  ) : (
    <ListRow className="items-center">
      {inside}
      {note && <ListRowTrailing className="font-sans text-sm">{note}</ListRowTrailing>}
    </ListRow>
  );
}

/** Where a law's page has the lessons of its course. */
export const LESSONS_ID = "lessons";

function useLawTitle(): (card: LawCard) => string {
  const t = useExtracted();

  return ({ basis }) => {
    if (basis === "maybe") {
      return t({
        description:
          "Over what a training covers where some places order it by law, when we don't know if this one does.",
        message: "What it usually covers",
      });
    }

    return basis === "law"
      ? t({
          description: "Over the questions about one law on training.",
          message: "What the law asks",
        })
      : t({
          description:
            "Over the questions about a training that official guides speak of and no law orders for everybody.",
          message: "What the guides say",
        });
  };
}

/**
 * Each line follows the first lesson that covers it, whose number stands once. A lesson no line is about
 * stands there by its own name, so every one can be read, the last questions too.
 */
function useCourseLines({
  asks,
  card,
  company,
  lessons,
  place,
}: {
  asks: readonly Ask[];
  card: LawCard;
  company: string;
  lessons: readonly OurLesson[] | null;
  place?: Place;
}): Line[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const conditionOf = useConditionWords(place);

  const titles = [
    ...(findLawCourse(card)?.lessons ?? []).map(({ title }) => readWords(title, locale)),
    t({
      description: "The end of a course on a law: a short test about all its lessons.",
      message: "Questions on all of it",
    }),
  ];

  return titles.flatMap((title, index): Line[] => {
    const number = index + 1;

    const href = lessons?.[index]?.id
      ? getLawLessonPath({ cardId: card.id, company, place: number })
      : null;

    const covered = asks.filter((ask) => listLessons(card, ask)[0] === number);

    return covered.length === 0
      ? [{ href, key: `lesson-${number}`, number, title }]
      : covered.map((ask, line) => ({
          detail: conditionOf(ask, card),
          href,
          key: ask.id,
          number: line === 0 ? number : null,
          title: readWords(ask.words, locale),
        }));
  });
}

function CourseLines({
  action,
  asks,
  card,
  company,
  lessons,
  place,
}: Omit<Parameters<typeof useCourseLines>[0], "asks"> & {
  action?: React.ReactNode;
  asks: readonly Ask[];
}) {
  const title = useLawTitle();
  const lines = useCourseLines({ asks, card, company, lessons, place });

  return (
    <PageSection className="scroll-mt-20" id={LESSONS_ID}>
      <PageSectionHeader>
        <PageSectionTitle>{title(card)}</PageSectionTitle>
        {action}
      </PageSectionHeader>
      <ListGroup>
        {lines.map((line) => (
          <LawLine key={line.key} line={line} />
        ))}
      </ListGroup>
    </PageSection>
  );
}

function usePlainLine(card: LawCard, place?: Place): (ask: Ask) => Line {
  const locale = useAppLocale();
  const conditionOf = useConditionWords(place);

  return (ask) => ({
    detail: conditionOf(ask, card),
    href: null,
    key: ask.id,
    title: readWords(ask.words, locale),
  });
}

function PlainLines({
  action,
  asks,
  card,
  place,
  untaughtIds,
}: {
  action?: React.ReactNode;
  asks: readonly Ask[];
  card: LawCard;
  place?: Place;
  untaughtIds?: readonly string[];
}) {
  const t = useExtracted();
  const title = useLawTitle();
  const toLine = usePlainLine(card, place);

  return (
    asks.length > 0 && (
      <PageSection>
        <PageSectionHeader>
          <PageSectionTitle>{title(card)}</PageSectionTitle>
          {action}
        </PageSectionHeader>
        <ListGroup>
          {asks.map((ask) => (
            <LawLine
              key={ask.id}
              line={toLine(ask)}
              note={
                untaughtIds?.includes(ask.id)
                  ? t({
                      description:
                        "Beside something a law asks, once the company changed the lesson that taught it.",
                      message: "Check it’s still there",
                    })
                  : undefined
              }
            />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}

function PersonLines({
  asks,
  card,
  place,
  recordHref,
}: {
  asks: readonly Ask[];
  card: LawCard;
  place?: Place;
  recordHref?: string;
}) {
  const t = useExtracted();
  const toLine = usePlainLine(card, place);

  return (
    asks.length > 0 && (
      <PageSection>
        <PageSectionHeader>
          <PageSectionTitle>
            {t({
              description: "Beside a training that a person has to teach, never a screen.",
              message: "Taught in person",
            })}
          </PageSectionTitle>
          {recordHref && (
            <LearnLink
              className={buttonVariants({ edge: "end", size: "sm", variant: "ghost" })}
              href={recordHref}
            >
              {t({
                description:
                  "[navigation-action] Opens the page where somebody records a training a person taught in a room: the day, the place and who was there.",
                message: "Record a class",
              })}
            </LearnLink>
          )}
        </PageSectionHeader>
        <ListGroup>
          {asks.map((ask) => (
            <LawLine key={ask.id} line={toLine(ask)} />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}

export function LawLines({
  action,
  askIds,
  card,
  company,
  isTaughtHere = true,
  lessons,
  place,
  recordFor,
  untaughtIds,
}: {
  action?: React.ReactNode;
  /** Left out, all of it. */
  askIds?: readonly string[];
  card: LawCard;
  company: string;
  isTaughtHere?: boolean;
  /** Null while we're writing them. */
  lessons: readonly OurLesson[] | null;
  /** Where it's read for, whose own name no line says again. */
  place?: Place;
  recordFor?: string;
  /** The course is the company's own copy: these no lesson of it is known to teach. */
  untaughtIds?: readonly string[];
}) {
  const asks = card.asks.filter(({ id }) => !askIds || askIds.includes(id));
  const taught = asks.filter(({ by }) => by === "lesson");

  return (
    <>
      {isTaughtHere && !untaughtIds ? (
        <CourseLines
          action={action}
          asks={taught}
          card={card}
          place={place}
          company={company}
          lessons={lessons}
        />
      ) : (
        <PlainLines
          action={action}
          asks={taught}
          card={card}
          place={place}
          untaughtIds={untaughtIds}
        />
      )}
      <PersonLines
        asks={asks.filter(({ by }) => by === "person")}
        card={card}
        place={place}
        recordHref={recordFor && getRequirementPath(company, recordFor, "/taught")}
      />
    </>
  );
}

/** What it asks of the company itself, to be read before there's a training to tick it on. */
export function CompanyLines({
  askIds,
  card,
  place,
}: {
  askIds: readonly string[];
  card: LawCard;
  place: Place;
}) {
  const t = useExtracted();
  const toLine = usePlainLine(card, place);
  const asks = card.asks.filter(({ by, id }) => by === "company" && askIds.includes(id));

  return (
    asks.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "On the page of a training a law asks for, over what the company itself has to do, such as a poster to hang.",
            message: "Your part",
          })}
        </PageSectionTitle>
        <ListGroup>
          {asks.map((ask) => (
            <LawLine key={ask.id} line={toLine(ask)} />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
