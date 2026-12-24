import { useLawPlaceName } from "@/components/laws/law-words";
import { readWords } from "@/lib/laws";
import { getReadyLawPath, getRequirementPath } from "@/lib/required-paths";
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
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { LawFactChips } from "./law-fact-chips";
import { LawQuestion } from "./law-question";
import { useNoCourseLabel } from "./no-course";
import { SetUp } from "./set-up";
import { useLawOften } from "./use-rule-words";

type List = z.output<typeof readLawList.output>;
type Law = List["laws"][number];

/** How a training is taught, or that it's on the company's list already. */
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

    const ways: Record<Law["taught"], string> = {
      elsewhere: noCourse("elsewhere"),
      here: t({
        description: "Title over mandatory courses that are written and nobody was given yet.",
        message: "Ready to give",
      }),
      inPerson: noCourse("inPerson"),
      soon: t({
        description: "Beside a course on a law that we're still writing.",
        message: "Soon",
      }),
    };

    return ways[taught];
  };
}

function LawRow({ card, company, law }: { card: LawCard; company: string; law: Law }) {
  const locale = useAppLocale();
  const lawOften = useLawOften();
  const wayTaught = useWayTaught();
  const [text] = card.texts;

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
      href={
        law.trainingId
          ? getRequirementPath(company, law.trainingId)
          : getReadyLawPath(company, card.id)
      }
    >
      <ListRowContent>
        <ListRowTitle>{readWords(card.name, locale)}</ListRowTitle>
        <ListRowDescription>
          {[readWords(card.who.people, locale), lawOften(law)].filter(Boolean).join(", ")}
        </ListRowDescription>
      </ListRowContent>
      <ListRowTrailing className="hidden w-36 shrink-0 sm:flex">
        {wayTaught(law)}
      </ListRowTrailing>
    </ListRowLinkWithAction>
  );
}

function LawRows({ company, laws, title }: { company: string; laws: Law[]; title?: string }) {
  if (laws.length === 0) {
    return null;
  }

  const rows = (
    <ListGroup>
      {laws.map((law) => {
        const card = findLawCard(law.cardId);
        return card && <LawRow card={card} company={company} key={card.id} law={law} />;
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

/** Where they are and what they do decide the list, and one question at a time makes it right. */
export function LawCheck({
  company,
  list: { laws, place, question },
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
  const ordered = laws.filter(({ isOrdered, isUnsure }) => isOrdered && !isUnsure);
  const unsure = laws.filter(({ isOrdered, isUnsure }) => isOrdered && isUnsure);

  const toSetUp = ordered.filter(({ taught, trainingId }) => taught !== "soon" && !trainingId);

  return (
    <>
      <LawFactChips
        company={company}
        facts={companyFactsSchema.strip().parse(settings)}
        placeName={nameOf({ country, ...(region && { region }), ...(!region && city && { city }) })}
      />
      {question && (
        <LawQuestion company={company} key={JSON.stringify(question)} question={question} />
      )}
      {ordered.length > 0 ? (
        <LawRows company={company} laws={ordered} />
      ) : (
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
        laws={unsure}
        title={t({
          description:
            "Over trainings a law asks some companies for, when we don't know if this company is one of them.",
          message: "Maybe these too",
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
              <ListRowLink href={getRequirementPath(company, id)} key={id}>
                <ListRowContent>
                  <ListRowTitle>{title}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {ordered.some(({ taught }) => taught === "inPerson") && (
        <p className="text-muted-foreground max-w-prose text-sm">
          {t({
            description:
              "Under a list of trainings laws ask for, about the ones only a person can teach.",
            message:
              "For what’s taught in person, record who taught it and when, and we’ll keep the dates.",
          })}
        </p>
      )}
      {toSetUp.length > 0 && (
        <SetUp cardIds={toSetUp.map(({ cardId }) => cardId)} company={company} />
      )}
    </>
  );
}
