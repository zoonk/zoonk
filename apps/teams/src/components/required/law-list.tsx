import { LawCoverage } from "@/components/laws/law-coverage";
import { useLawTitle } from "@/components/laws/law-titles";
import { useLawPlaceName } from "@/components/laws/law-words";
import { readWords } from "@/lib/read-words";
import { getReadyLawPath, getRequirementPath, withFrom } from "@/lib/required-paths";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { type readLawList } from "@zoonk/core/teams/required/list-laws";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { PresentationIcon, RepeatIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { type z } from "zod";
import { AddLawButton } from "./add-law";
import { AskState, LawsPlace, WorkKinds } from "./law-picks";
import { useNoCourseLabel } from "./no-course";
import { useLawOften } from "./use-rule-words";

type List = z.output<typeof readLawList.output>;
type Section = List["sections"][number];
type Law = Section["laws"][number];

/** Null for a company's own place, so its addresses stay plain. */
type Where = { company: string; place: string | null };

const PICTURE_SIZE = 56;

/** One thing about it: how often, or that nobody takes it here. Whom it's for is on its own page. */
function LawLine({ law: { isRead, rounds, taught } }: { law: Law }) {
  const t = useExtracted();
  const format = useFormatter();
  const lawOften = useLawOften();
  const noCourse = useNoCourseLabel();

  const often = format.list(
    rounds.flatMap((round) => lawOften(round) ?? []),
    { type: "disjunction" },
  );

  if (!isRead) {
    return t({
      description:
        "Under a training some states order by law, on the list of a state whose own rule we haven't read.",
      message: "We haven’t read this state’s rule",
    });
  }

  if (taught === "inPerson") {
    return (
      <>
        <PresentationIcon aria-hidden="true" />
        {[noCourse(taught), often].filter(Boolean).join(", ")}
      </>
    );
  }

  if (taught !== "here") {
    return noCourse(taught);
  }

  return (
    often && (
      <>
        <RepeatIcon aria-hidden="true" />
        <span className="first-letter:uppercase">{often}</span>
      </>
    )
  );
}

/** One training a law asks for. The card opens it, and its button puts it on the company's list. */
function LawCard({ company, law, place }: Where & { law: Law }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const titleOf = useLawTitle();
  const { cardId, name, picture, trainingId } = law;
  const title = titleOf(cardId, name);

  const schedules = findLawCard(cardId)?.schedules?.map(({ id, words }) => ({
    id,
    words: readWords(words, locale),
  }));

  return (
    <li className="bg-muted/70 hover:bg-muted relative flex min-w-0 items-center gap-4 rounded-xl p-4 transition-colors">
      <LessonPicture
        className="text-muted-foreground size-14"
        picture={picture}
        size={PICTURE_SIZE}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <LearnLink
          className="long-words focus-visible:after:ring-ring/50 font-medium text-balance wrap-anywhere outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px]"
          href={withFrom(
            trainingId
              ? getRequirementPath(company, trainingId)
              : getReadyLawPath(company, cardId, place),
            "laws",
          )}
        >
          {title}
        </LearnLink>
        <span className="text-muted-foreground flex items-center gap-1.5 text-xs [&_svg]:size-3.5 [&_svg]:shrink-0">
          <LawLine law={law} />
        </span>
      </div>
      {trainingId ? (
        <span aria-hidden="true" className="shrink-0 px-3 text-sm font-medium">
          {t({
            description: "[open-action] On a training that's on the company's list already.",
            message: "Open",
          })}
        </span>
      ) : (
        <span className="relative shrink-0">
          <AddLawButton
            cardId={cardId}
            company={company}
            place={place}
            schedules={schedules}
            title={title}
          />
        </span>
      )}
    </li>
  );
}

function LawCards({ laws, ...where }: Where & { laws: readonly Law[] }) {
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {laws.map((law) => (
        <LawCard key={law.cardId} law={law} {...where} />
      ))}
    </ul>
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
  list: { asksRegion, isElsewhere, place, sections, workHere },
}: {
  company: string;
  facts: CompanyFacts;
  list: List;
}) {
  const t = useExtracted();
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
        {asked.length > 0 && <LawCards laws={asked} {...where} />}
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
          <LawCards laws={rest} {...where} />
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
          <LawCards laws={chosen} {...where} />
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
