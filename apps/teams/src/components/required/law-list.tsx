import { useWorkWords } from "@/components/company/work-words";
import { LawCoverage } from "@/components/laws/law-coverage";
import { useLawTitle } from "@/components/laws/law-titles";
import { useLawPlaceName } from "@/components/laws/law-words";
import { readWords } from "@/lib/read-words";
import { getReadyLawPath, getRequirementPath, withFrom } from "@/lib/required-paths";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { type readLawList } from "@zoonk/core/teams/required/list-laws";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLinkWithAction,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted, useFormatter } from "next-intl";
import { type z } from "zod";
import { AddLawButton } from "./add-law";
import { LawIcon } from "./law-icon";
import { AskState, LawPicks } from "./law-picks";
import { useNoCourseLabel } from "./no-course";
import { useLawOften } from "./use-rule-words";

type List = z.output<typeof readLawList.output>;
type Section = List["sections"][number];
type Law = Section["laws"][number];

/** Null for a company's own place, so its addresses stay plain. */
type Where = { company: string; place: string | null };

export function LawListTitle({ asksRegion, place }: Pick<List, "asksRegion" | "place">) {
  const t = useExtracted();
  const nameOf = useLawPlaceName();
  const { country, region } = place;

  if (asksRegion) {
    return t({
      description:
        "The page that lists the laws on training at work, of the place a company is in.",
      message: "Training laws",
    });
  }

  return t({
    description:
      "Title over a list of the laws on training at work in one place. {place} is a country or a state, such as Brazil or New York.",
    message: "Training laws in {place}",
    values: { place: nameOf({ country, ...(region && { region }) }) },
  });
}

/** Whom it's for, how often, and whether we have no course on it. Whether that's this company is the company's to say. */
function useLawLine(): (law: Law) => string {
  const t = useExtracted();
  const locale = useAppLocale();
  const format = useFormatter();
  const lawOften = useLawOften();
  const noCourse = useNoCourseLabel();

  return ({ isRead, rounds, startsOn, taught, who }) => {
    if (!isRead) {
      return t({
        description:
          "Under a training some states order by law, on the list of a state whose own rule we haven't read.",
        message: "We haven’t read this state’s rule",
      });
    }

    const often = format.list(
      rounds.flatMap((round) => lawOften(round) ?? []),
      { type: "disjunction" },
    );

    const starts =
      startsOn &&
      t({
        description: "At the end of a line about a law that starts on a day still ahead.",
        message: "from {day}",
        values: {
          day: formatIsoDate({ isoDate: startsOn, locale, today: startsOn, year: "always" }),
        },
      });

    return [readWords(who, locale), often, starts, taught !== "here" && noCourse(taught)]
      .filter(Boolean)
      .join(" · ");
  };
}

function OnYourList() {
  const t = useExtracted();

  return (
    <span className="flex shrink-0">
      <DoneMark />
      <span className="sr-only">
        {t({
          description: "Read aloud beside a course that's on the company's list already.",
          message: "On your list",
        })}
      </span>
    </span>
  );
}

function LawRow({ company, law, place }: Where & { law: Law }) {
  const locale = useAppLocale();
  const lineOf = useLawLine();
  const titleOf = useLawTitle();
  const { cardId, name, trainingId } = law;
  const title = titleOf(cardId, name);

  const schedules = findLawCard(cardId)?.schedules?.map(({ id, words }) => ({
    id,
    words: readWords(words, locale),
  }));

  return (
    <ListRowLinkWithAction
      action={
        trainingId ? (
          <OnYourList />
        ) : (
          <AddLawButton
            cardId={cardId}
            company={company}
            place={place}
            schedules={schedules}
            title={title}
          />
        )
      }
      className="pe-2"
      href={withFrom(
        trainingId
          ? getRequirementPath(company, trainingId)
          : getReadyLawPath(company, cardId, place),
        "laws",
      )}
    >
      <ListRowIcon>
        <LawIcon cardId={cardId} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription>{lineOf(law)}</ListRowDescription>
      </ListRowContent>
    </ListRowLinkWithAction>
  );
}

function useSectionName(): (about: Section["about"]) => string {
  const t = useExtracted();
  const work = useWorkWords();
  const nameOf = useLawPlaceName();

  return (about) => {
    if (about.kind === "work") {
      return work[about.activity];
    }

    if (about.kind === "city") {
      return nameOf(about.place);
    }

    return about.kind === "everybody"
      ? t({
          description:
            "Over the laws on training that aren't about one kind of work, above others under names such as “Food” and “Shops”.",
          message: "Any kind of work",
        })
      : t({
          description:
            "Over trainings that help a company and that no law orders for everybody, such as one on AI.",
          message: "No law asks every company for these",
        });
  };
}

function LawSection({ company, place, section: { about, laws } }: Where & { section: Section }) {
  const nameOf = useSectionName();

  return (
    <PageSection>
      <PageSectionTitle>{nameOf(about)}</PageSectionTitle>
      <ListGroup>
        {laws.map((law) => (
          <LawRow company={company} key={law.cardId} law={law} place={place} />
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Closed under its count, so nothing here disappears by what somebody ticked. */
function OtherLaws({ laws, name, ...where }: Where & { laws: Law[]; name: string }) {
  const t = useExtracted();
  const count = laws.length;

  return (
    count > 0 && (
      <Disclosure
        summary={t({
          description:
            "Opens the rest of a list of a place's laws on training, under those for the work a company ticked. {place} is a country or a state, such as New York.",
          message: "{count, number} more in {place}",
          values: { count, place: name },
        })}
      >
        <ListGroup>
          {laws.map((law) => (
            <LawRow key={law.cardId} law={law} {...where} />
          ))}
        </ListGroup>
      </Disclosure>
    )
  );
}

function isRest({ about }: Section): boolean {
  return about.kind === "work" && !about.isPicked;
}

function isLaw({ about }: Section): boolean {
  return about.kind !== "noLaw";
}

export function LawList({
  company,
  facts,
  list: { asksRegion, isElsewhere, place, sections, workHere },
}: {
  company: string;
  facts: CompanyFacts;
  list: List;
}) {
  const nameOf = useLawPlaceName();
  const here = { country: place.country, ...(place.region && { region: place.region }) };
  const name = nameOf(here);

  if (asksRegion) {
    return <AskState company={company} country={place.country} isElsewhere={isElsewhere} />;
  }

  const where: Where = {
    company,
    place: isElsewhere ? [place.country, place.region].filter(Boolean).join("-") : null,
  };

  return (
    <>
      <LawPicks company={company} facts={facts} place={place} placeName={name} shown={workHere} />
      {sections
        .filter((section) => isLaw(section) && !isRest(section))
        .map((section) => (
          <LawSection key={JSON.stringify(section.about)} section={section} {...where} />
        ))}
      <OtherLaws
        laws={sections.filter((section) => isRest(section)).flatMap(({ laws }) => laws)}
        name={name}
        {...where}
      />
      {sections
        .filter((section) => !isLaw(section))
        .map((section) => (
          <LawSection key={section.about.kind} section={section} {...where} />
        ))}
      <LawCoverage
        cards={sections.flatMap(({ laws }) =>
          laws.flatMap(({ cardId }) => findLawCard(cardId) ?? []),
        )}
        name={name}
        place={here}
      />
    </>
  );
}
