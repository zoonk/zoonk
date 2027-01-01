import { LawCoverage } from "@/components/laws/law-coverage";
import { useLawTitle } from "@/components/laws/law-titles";
import { useLawPlaceName } from "@/components/laws/law-words";
import { getReadyLawPath, getRequirementPath, withFrom } from "@/lib/required-paths";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { type readLawList } from "@zoonk/core/teams/required/list-laws";
import { CourseCover, CourseShelf } from "@zoonk/learn/_components/course-cover";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { CheckIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { type z } from "zod";
import { AskState, LawsPlace, WorkKinds } from "./law-picks";
import { useNoCourseLabel } from "./no-course";
import { InPerson, type RequiredTraining, TrainingState } from "./required-covers";
import { useEvery } from "./use-rule-words";

type List = z.output<typeof readLawList.output>;
type Section = List["sections"][number];
type Law = Section["laws"][number];

/** Null for a company's own place, so its addresses stay plain. */
type Where = {
  company: string;
  /** What's on the company's list, as its own page shows it. */
  going: readonly RequiredTraining[];
  place: string | null;
  today: string;
};

/** One thing about it: how often, or why nobody takes it here. */
function useLawLabel(): (law: Law) => React.ReactNode {
  const t = useExtracted();
  const format = useFormatter();
  const every = useEvery();
  const noCourse = useNoCourseLabel();

  const labelOf = ({ isRead, rounds, taught }: Law): React.ReactNode => {
    if (!isRead) {
      return t({
        description:
          "Under a training some states order by law, on the list of a state whose own rule we haven't read.",
        message: "We haven’t read it yet",
      });
    }

    if (taught === "inPerson") {
      return <InPerson />;
    }

    const often = format.list(
      new Set(rounds.flatMap(({ everyMonths }) => (everyMonths ? every(everyMonths) : []))),
      { type: "disjunction" },
    );

    return noCourse(taught) ?? (often && <span className="first-letter:uppercase">{often}</span>);
  };

  return labelOf;
}

/** A law as a course on a shelf. One on the company's list looks as it does there, and opens there. */
function LawCover({ company, going, law, place, today }: Where & { law: Law }) {
  const t = useExtracted();
  const titleOf = useLawTitle();
  const labelOf = useLawLabel();
  const { cardId, name, picture, trainingId } = law;
  const training = going.find(({ id }) => id === trainingId);

  return (
    <CourseCover
      mark={
        trainingId &&
        !training?.all && (
          <CheckIcon
            aria-label={t({
              description:
                "Read aloud: a check on a training a law asks for, which is on the company's list already.",
              message: "On your list",
            })}
            className="size-4"
          />
        )
      }
      open={{
        href: withFrom(
          trainingId
            ? getRequirementPath(company, trainingId)
            : getReadyLawPath(company, cardId, place),
          "laws",
        ),
      }}
      picture={picture}
      title={titleOf(cardId, name)}
    >
      {training ? <TrainingState today={today} training={training} /> : labelOf(law)}
    </CourseCover>
  );
}

function LawShelf({ laws, ...where }: Where & { laws: readonly Law[] }) {
  return (
    <CourseShelf size="medium">
      {laws.map((law) => (
        <LawCover key={law.cardId} law={law} {...where} />
      ))}
    </CourseShelf>
  );
}

/** A city's part of a state's law is on the same card, so each is here once. */
function listLaws(sections: readonly Section[]): Law[] {
  const laws = sections.flatMap((section) => section.laws);
  return laws.filter((law, at) => laws.findIndex(({ cardId }) => cardId === law.cardId) === at);
}

/** For work the company didn't tick. */
function isRest({ about }: Section): boolean {
  return about.kind === "work" && !about.isPicked;
}

export function LawList({
  company,
  facts,
  going,
  list: { asksRegion, isElsewhere, place, sections, workHere },
  today,
}: { company: string; facts: CompanyFacts; list: List } & Pick<Where, "going" | "today">) {
  const t = useExtracted();
  const nameOf = useLawPlaceName();
  const here = { country: place.country, ...(place.region && { region: place.region }) };
  const name = nameOf(here);

  if (asksRegion) {
    return <AskState company={company} country={place.country} isElsewhere={isElsewhere} />;
  }

  const where: Where = {
    company,
    going,
    place: isElsewhere ? [place.country, place.region].filter(Boolean).join("-") : null,
    today,
  };

  const asked = listLaws(
    sections.filter((section) => section.about.kind !== "noLaw" && !isRest(section)),
  );

  const askedIds = new Set(asked.map(({ cardId }) => cardId));

  const rest = listLaws(sections.filter((section) => isRest(section))).filter(
    ({ cardId }) => !askedIds.has(cardId),
  );

  const chosen = listLaws(sections.filter(({ about }) => about.kind === "noLaw"));

  return (
    <>
      {workHere.length > 0 && <WorkKinds company={company} kinds={workHere} work={facts.work} />}
      <PageSection className="gap-4">
        <LawsPlace company={company} facts={facts} place={place} placeName={name} />
        {asked.length > 0 && <LawShelf laws={asked} {...where} />}
      </PageSection>
      {rest.length > 0 && (
        <Disclosure
          summary={t({
            description:
              "Opens the rest of a list of a place's laws on training, under those for the work a company ticked. {place} is a country or a state, such as New York.",
            message: "{count, number} more in {place}",
            values: { count: rest.length, place: name },
          })}
        >
          <LawShelf laws={rest} {...where} />
        </Disclosure>
      )}
      {chosen.length > 0 && (
        <PageSection className="gap-4">
          <PageSectionTitle className="text-base">
            {t({
              description:
                "Over trainings that help a company and that no law orders for everybody, such as one on AI.",
              message: "No law asks every company for these",
            })}
          </PageSectionTitle>
          <LawShelf laws={chosen} {...where} />
        </PageSection>
      )}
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
