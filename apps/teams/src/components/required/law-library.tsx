import { useLawPlaceName, usePlaceNames } from "@/components/laws/law-words";
import { listLawsByPlace, readWords } from "@/lib/laws";
import { getReadyLawPath, getRequiredPath, getRequirementPath } from "@/lib/required-paths";
import { getWayTaught } from "@zoonk/core/requirements/course-hours";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard, hasLessons } from "@zoonk/core/requirements/requirements";
import { type readLawList } from "@zoonk/core/teams/required/law-list";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { MapPinIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { LawIcon } from "./law-icon";
import { LawQuestion } from "./law-question";
import { type WayTaught, useNoCourseLabel } from "./no-course";
import { useLawOften } from "./use-rule-words";

type List = z.output<typeof readLawList.output>;
type Law = List["laws"][number];

function PlaceChip({
  children,
  href,
  isCurrent,
}: {
  children: React.ReactNode;
  href: string;
  isCurrent: boolean;
}) {
  return (
    <LearnLink
      aria-current={isCurrent ? "page" : undefined}
      className={cn(
        "border-input flex h-11 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium",
        isCurrent && "border-foreground bg-muted ring-foreground ring-1 ring-inset",
      )}
      href={href}
      scroll={false}
    >
      {children}
    </LearnLink>
  );
}

/** How long a course is, or why there's none to open yet. */
function LawSize({ card, taught }: { card: LawCard; taught: WayTaught }) {
  const t = useExtracted();
  const noCourse = useNoCourseLabel();

  if (taught === "soon") {
    return t({
      description: "Beside a course on a law that we're still writing.",
      message: "Soon",
    });
  }

  if (taught !== "here") {
    return noCourse(taught);
  }

  return (
    hasLessons(card) &&
    t("{count, plural, one {# lesson} other {# lessons}}", { count: card.lessons.length })
  );
}

/** One of ours. What's on the company's list already opens there. */
function LawRow({ card, company, law }: { card: LawCard; company: string; law?: Law }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const lawOften = useLawOften();
  const isMine = Boolean(law?.trainingId);

  const often = law && lawOften(law);

  return (
    <ListRowLink
      href={
        law?.trainingId
          ? getRequirementPath(company, law.trainingId)
          : getReadyLawPath(company, card.id)
      }
    >
      <ListRowIcon>
        <LawIcon cardId={card.id} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{readWords(card.name, locale)}</ListRowTitle>
        <ListRowDescription>
          {[readWords(card.who.people, locale), often].filter(Boolean).join(", ")}
        </ListRowDescription>
      </ListRowContent>
      <ListRowTrailing className="shrink-0">
        {isMine ? (
          <>
            <DoneMark />
            <span className="sr-only">
              {t({
                description: "Read aloud beside a course that's on the company's list already.",
                message: "On your list",
              })}
            </span>
          </>
        ) : (
          <LawSize
            card={card}
            taught={law?.taught ?? getWayTaught(card, { place: card.places[0] ?? { country: "" } })}
          />
        )}
      </ListRowTrailing>
    </ListRowLink>
  );
}

function LawGroup({
  company,
  laws,
  title,
}: {
  company: string;
  laws: readonly { card: LawCard | null; law?: Law }[];
  title: string;
}) {
  return laws.length === 0 ? null : (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      <ListGroup>
        {laws.map(
          ({ card, law }) =>
            card && <LawRow card={card} company={company} key={card.id} law={law} />,
        )}
      </ListGroup>
    </PageSection>
  );
}

/** What may reach them, under the one question whose answer says so. */
function MaybeLaws({
  company,
  laws,
  question,
}: { company: string; laws: readonly { card: LawCard | null; law: Law }[] } & Pick<
  List,
  "question"
>) {
  const t = useExtracted();

  return (
    laws.length > 0 && (
      <>
        {question && (
          <LawQuestion company={company} key={JSON.stringify(question)} question={question} />
        )}
        <LawGroup
          company={company}
          laws={laws}
          title={t({
            description:
              "Over trainings a law asks some companies for, when we don't know if this company is one of them.",
            message: "Maybe these too",
          })}
        />
      </>
    )
  );
}

function HereLaws({
  company,
  laws,
  name,
  question,
}: { company: string; name: string } & Pick<List, "laws" | "question">) {
  const t = useExtracted();
  const cards = laws.map((law) => ({ card: findLawCard(law.cardId), law }));
  const sure = cards.filter(({ law }) => !law.isUnsure);

  const isSoon = ({ law: { taught, trainingId } }: (typeof cards)[number]) =>
    taught === "soon" && !trainingId;

  const ready = sure.filter((one) => !isSoon(one));

  return (
    <>
      <LawGroup
        company={company}
        laws={ready.filter(({ law }) => law.isOrdered)}
        title={t({
          description:
            "Over the trainings laws ask for in a place. {place} is a country, a state or a city, such as New York or Brazil.",
          message: "What the law asks in {place}",
          values: { place: name },
        })}
      />
      <LawGroup
        company={company}
        laws={ready.filter(({ law }) => !law.isOrdered)}
        title={t({
          description: "Over trainings no law asks for and most companies give.",
          message: "Most companies add these",
        })}
      />
      <MaybeLaws
        company={company}
        laws={cards.filter(({ law }) => law.isUnsure)}
        question={question}
      />
      <LawGroup
        company={company}
        laws={sure.filter((one) => isSoon(one))}
        title={t({
          description: "Over courses on laws that Zoonk is still writing.",
          message: "We’re writing these",
        })}
      />
    </>
  );
}

function AllLaws({ company, laws }: { company: string; laws: List["laws"] }) {
  const locale = useAppLocale();
  const places = usePlaceNames();
  const mine = new Map(laws.map((law) => [law.cardId, law]));

  return listLawsByPlace(locale).map((group) => (
    <LawGroup
      company={company}
      key={group.place}
      laws={group.laws.map((card) => ({ card, law: mine.get(card.id) }))}
      title={places[group.place]}
    />
  ));
}

/** Mandatory training, already written: what the law asks here first, then what most companies add. */
export function LawLibrary({
  company,
  laws,
  place: { city, country, region },
  question,
  shown,
}: {
  company: string;
  laws: List["laws"];
  place: List["place"];
  question: List["question"];
  shown: "all" | "here";
}) {
  const t = useExtracted();
  const nameOf = useLawPlaceName();
  const name = nameOf({ country, ...(region && { region }), ...(!region && city && { city }) });
  const path = getRequiredPath(company, "/library");

  return (
    <>
      <nav aria-label={t("Places")} className="flex flex-wrap gap-2">
        <PlaceChip href={path} isCurrent={shown === "here"}>
          <MapPinIcon aria-hidden="true" className="text-muted-foreground size-4" />
          {name}
        </PlaceChip>
        <PlaceChip href={`${path}?place=all`} isCurrent={shown === "all"}>
          {t({
            description: "Shows mandatory trainings of every country, not only the company's own.",
            message: "All places",
          })}
        </PlaceChip>
      </nav>
      {shown === "here" ? (
        <HereLaws company={company} laws={laws} name={name} question={question} />
      ) : (
        <AllLaws company={company} laws={laws} />
      )}
    </>
  );
}
