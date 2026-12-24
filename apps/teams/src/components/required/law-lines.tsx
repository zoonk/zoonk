import { useConditionWords } from "@/components/laws/law-words";
import { listLessons } from "@/components/laws/list-lessons";
import { readWords } from "@/lib/laws";
import { getLawLessonPath, getRequirementPath } from "@/lib/required-paths";
import { findLawCourse } from "@zoonk/core/requirements/course-hours";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type OurLesson } from "@zoonk/core/teams/try/our-lessons";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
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
  /** Which companies or people it's only for. */
  detail?: string;
  href: string | null;
  key: string;
  /** The lesson's, from 1. Null where no lesson of ours stands behind it. */
  number: number | null;
  title: string;
};

function LawLine({ line: { detail, href, number, title }, note }: { line: Line; note?: string }) {
  const inside = (
    <>
      {number !== null && (
        <ListRowLeading className="text-muted-foreground font-mono text-xs">
          {number}
        </ListRowLeading>
      )}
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

function useLawTitle(): (card: LawCard) => string {
  const t = useExtracted();

  return ({ basis }) =>
    basis === "law"
      ? t({
          description: "Over the questions about one law on training.",
          message: "What the law asks",
        })
      : t({
          description:
            "Over the questions about a training that official guides speak of and no law orders for everybody.",
          message: "What the guides say",
        });
}

/**
 * What the law asks, in the order of our lessons: each line wears the number of the first lesson that covers it and
 * opens it. A lesson no line is about stands there by its own name, so every one can be read, the last questions too.
 */
function useCourseLines({
  asks,
  card,
  company,
  lessons,
}: {
  asks: readonly Ask[];
  card: LawCard;
  company: string;
  lessons: readonly OurLesson[] | null;
}): Line[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const conditionOf = useConditionWords();

  const titles = [
    ...(findLawCourse(card)?.lessons ?? []).map(({ title }) => readWords(title, locale)),
    t({
      description: "The end of a course on a law: a short test about all its lessons.",
      message: "Questions on all of it",
    }),
  ];

  return titles.flatMap((title, index) => {
    const number = index + 1;

    const href = lessons?.[index]?.id
      ? getLawLessonPath({ cardId: card.id, company, place: number })
      : null;

    const covered = asks.filter((ask) => listLessons(card, ask)[0] === number);

    return covered.length === 0
      ? [{ href, key: `lesson-${number}`, number, title }]
      : covered.map(({ for: condition, id, words }) => ({
          detail: condition && conditionOf(condition),
          href,
          key: id,
          number,
          title: readWords(words, locale),
        }));
  });
}

/** Each thing the law asks beside the lesson that covers it, so nobody has to believe us. */
function CourseLines({
  action,
  asks,
  card,
  company,
  lessons,
}: Omit<Parameters<typeof useCourseLines>[0], "asks"> & {
  action?: React.ReactNode;
  asks: readonly Ask[];
}) {
  const title = useLawTitle();
  const lines = useCourseLines({ asks, card, company, lessons });

  return (
    <PageSection>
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

function usePlainLine(): (ask: Ask) => Line {
  const locale = useAppLocale();
  const conditionOf = useConditionWords();

  return ({ for: condition, id, words }) => ({
    detail: condition && conditionOf(condition),
    href: null,
    key: id,
    number: null,
    title: readWords(words, locale),
  });
}

/** The same where the lessons aren't ours: the company's own copy, or a course given somewhere else. */
function PlainLines({
  action,
  asks,
  card,
  untaughtIds,
}: {
  action?: React.ReactNode;
  asks: readonly Ask[];
  card: LawCard;
  untaughtIds?: readonly string[];
}) {
  const t = useExtracted();
  const title = useLawTitle();
  const toLine = usePlainLine();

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

/** What only somebody in the room may teach, with the way to say who was there. */
function PersonLines({ asks, recordHref }: { asks: readonly Ask[]; recordHref?: string }) {
  const t = useExtracted();
  const toLine = usePlainLine();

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

/** What a law asks people to learn: from our lessons, from a course of the company's own, or from somebody in a room. */
export function LawLines({
  action,
  askIds,
  card,
  company,
  isTaughtHere = true,
  lessons,
  recordFor,
  untaughtIds,
}: {
  /** What whoever runs training does with the course. */
  action?: React.ReactNode;
  /** Only what it asks of a company like this one. Left out, all of it. */
  askIds?: readonly string[];
  card: LawCard;
  company: string;
  /** Our lessons teach these. Without them the lines say only what to cover. */
  isTaughtHere?: boolean;
  /** Ours, as we wrote them. Null while we're writing them. */
  lessons: readonly OurLesson[] | null;
  /** The training somebody can record a class of. */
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
          company={company}
          lessons={lessons}
        />
      ) : (
        <PlainLines action={action} asks={taught} card={card} untaughtIds={untaughtIds} />
      )}
      <PersonLines
        asks={asks.filter(({ by }) => by === "person")}
        recordHref={recordFor && getRequirementPath(company, recordFor, "/taught")}
      />
    </>
  );
}
