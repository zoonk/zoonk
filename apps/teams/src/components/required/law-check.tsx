import { useWorkWords } from "@/components/company/work-words";
import { LawCoverage } from "@/components/laws/law-coverage";
import { useLawPlaceName } from "@/components/laws/law-words";
import { readLawTitle } from "@/lib/laws";
import { readPeople } from "@/lib/read-words";
import { getReadyLawPath, getRequirementPath, withFrom } from "@/lib/required-paths";
import { getLawCoverage } from "@zoonk/core/requirements/coverage";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type readCompanySettings } from "@zoonk/core/teams/company/change-company";
import { companyFactsSchema } from "@zoonk/core/teams/company/company-facts";
import { type readLawList } from "@zoonk/core/teams/required/law-list";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { AskAgain } from "./ask-again";
import { LawFactChips } from "./law-fact-chips";
import { LawQuestion } from "./law-question";
import { useNoCourseLabel } from "./no-course";
import { SetUp } from "./set-up";
import { useQuestionWords } from "./use-question-words";
import { useLawOften } from "./use-rule-words";

type List = z.output<typeof readLawList.output>;
type Law = List["laws"][number];

function useWayTaught(): (law: Law) => string {
  const t = useExtracted();
  const noCourse = useNoCourseLabel();

  return ({ taught, trainingId }) => {
    if (trainingId) {
      return t({
        description: "Read aloud beside a course that's on the company's list already.",
        message: "On your list",
      });
    }

    return taught === "here"
      ? t({
          description: "Beside one mandatory course that's written and nobody was given yet.",
          message: "Course ready",
        })
      : noCourse(taught);
  };
}

function LawRow({
  card,
  company,
  isAsking,
  law,
}: {
  card: LawCard;
  company: string;
  /** The question over the list is what decides, so no row says it too. */
  isAsking: boolean;
  law: Law;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const lawOften = useLawOften();
  const wayTaught = useWayTaught();
  const wordsOf = useQuestionWords();
  const work = useWorkWords();
  const text = card.texts.find(({ id }) => id === law.textId);
  // The rule stands at the end of the row, so its name isn't said here too.
  const { name } = readLawTitle(card, locale);
  const [missing] = law.missing;

  const turnsOn =
    missing && (missing.kind === "does" ? work[missing.activity] : wordsOf(missing).question);

  return (
    <ListRowLinkWithAction
      action={
        text && (
          <a
            className="soft-link text-muted-foreground hit-area relative flex w-32 shrink-0 justify-end font-mono text-xs"
            href={text.url}
            rel="noreferrer"
            target="_blank"
          >
            <span className="truncate">{text.name}</span>
          </a>
        )
      }
      href={withFrom(
        law.trainingId
          ? getRequirementPath(company, law.trainingId)
          : getReadyLawPath(company, card.id),
        "check",
      )}
    >
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        <ListRowDescription>
          {[readPeople(card, { groupId: law.groupId, locale }), lawOften(law)]
            .filter(Boolean)
            .join(", ")}
        </ListRowDescription>
        {turnsOn && !isAsking && (
          <ListRowDescription>
            {t({
              description:
                "Under a training a law may ask for. {question} is what the company didn't answer, and it decides.",
              message: "It turns on this: {question}",
              values: { question: turnsOn },
            })}
          </ListRowDescription>
        )}
        {law.startsOn && (
          <ListRowDescription>
            {t({
              description: "Under a training whose law starts on a day that's still ahead.",
              message: "Starts on {day}",
              values: {
                day: formatIsoDate({
                  isoDate: law.startsOn,
                  locale,
                  today: law.startsOn,
                  year: "always",
                }),
              },
            })}
          </ListRowDescription>
        )}
        <ListRowDescription className="sm:hidden">{wayTaught(law)}</ListRowDescription>
      </ListRowContent>
      <ListRowTrailing className="hidden w-36 shrink-0 sm:flex">{wayTaught(law)}</ListRowTrailing>
    </ListRowLinkWithAction>
  );
}

function LawRows({
  company,
  isAsking = false,
  laws,
  title,
}: {
  company: string;
  isAsking?: boolean;
  laws: Law[];
  title?: string;
}) {
  if (laws.length === 0) {
    return null;
  }

  const rows = (
    <ListGroup>
      {laws.map((law) => {
        const card = findLawCard(law.cardId);

        return (
          card && (
            <LawRow card={card} company={company} isAsking={isAsking} key={card.id} law={law} />
          )
        );
      })}
    </ListGroup>
  );

  return title ? (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      {rows}
    </PageSection>
  ) : (
    rows
  );
}

export function LawCheck({
  company,
  list: { laws, place, question, skipped },
  settings,
  unasked,
}: {
  company: string;
  list: List;
  settings: z.output<typeof readCompanySettings.output>;
  /** On the company's list from before it said something that puts their law out of reach. */
  unasked: readonly { id: string; title: string }[];
}) {
  const t = useExtracted();
  const nameOf = useLawPlaceName();
  const { city, country, region } = place;

  const placeName = nameOf({
    country,
    ...(region && { region }),
    ...(!region && city && { city }),
  });

  const here = { country, ...(region && { region }) };
  const isRead = getLawCoverage(here) !== "none";

  // What can be given today comes first.
  const ordered = laws
    .filter(({ isOrdered, isUnsure, startsOn }) => isOrdered && !isUnsure && !startsOn)
    .toSorted((one, other) => Number(other.taught === "here") - Number(one.taught === "here"));

  const unsure = laws.filter(({ isOrdered, isUnsure }) => isOrdered && isUnsure);
  const later = laws.filter((law) => law.isOrdered && !law.isUnsure && law.startsOn);

  const toSetUp = ordered.filter(({ taught, trainingId }) => taught !== "soon" && !trainingId);

  return (
    <div className="group/check contents">
      <LawFactChips
        company={company}
        facts={companyFactsSchema.strip().parse(settings)}
        placeName={placeName}
      />
      {question && (
        <LawQuestion company={company} key={JSON.stringify(question)} question={question} />
      )}
      <LawCoverage
        cards={laws.flatMap(({ cardId }) => findLawCard(cardId) ?? [])}
        name={nameOf(here)}
        place={here}
      />
      <LawRows company={company} laws={ordered} />
      {isRead && ordered.length === 0 && (
        <p className="text-muted-foreground max-w-prose text-sm">
          {t({
            description:
              "On a page of the trainings laws ask of a company, when we know of none for one like it.",
            message:
              "We don’t know of a law that asks a company like yours for training. Most companies still give a few, and they’re ready.",
          })}
        </p>
      )}
      <LawRows
        company={company}
        isAsking={question !== null}
        laws={unsure}
        title={t({
          description:
            "Over trainings a law asks some companies for, when we don't know if this company is one of them.",
          message: "Maybe these too",
        })}
      />
      {!question && skipped > 0 && <AskAgain company={company} />}
      <LawRows
        company={company}
        laws={later}
        title={t({
          description: "Over trainings whose law starts on a day that's still ahead.",
          message: "Starting later",
        })}
      />
      {unasked.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "Over trainings on a company's list whose law isn't about it, from what it just told us. Each opens its page, where it's taken off the list.",
              message: "On your list, but no law asks you for it",
            })}
          </PageSectionTitle>
          <ListGroup>
            {unasked.map(({ id, title }) => (
              <ListRowLink href={withFrom(getRequirementPath(company, id), "check")} key={id}>
                <ListRowContent>
                  <ListRowTitle>{title}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {ordered.some(({ taught }) => taught !== "here") && (
        <p className="text-muted-foreground max-w-prose text-sm">
          {t({
            description:
              "Under a list of trainings laws ask for, about the ones without a course of ours and the ones only a person can teach.",
            message:
              "When people take one somewhere else, record who and when, and we’ll keep the dates.",
          })}
        </p>
      )}
      {toSetUp.length > 0 && (
        // What somebody picked in the question isn't saved yet, and its own button is there instead.
        <div className="contents group-has-data-unsaved/check:hidden">
          <SetUp cardIds={toSetUp.map(({ cardId }) => cardId)} company={company} />
        </div>
      )}
    </div>
  );
}
