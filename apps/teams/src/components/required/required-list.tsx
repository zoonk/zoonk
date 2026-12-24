import { readWords } from "@/lib/laws";
import { getReadyLawPath, getRequiredPath, getRequirementPath } from "@/lib/required-paths";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard, hasLessons } from "@zoonk/core/requirements/requirements";
import { type readLawList } from "@zoonk/core/teams/required/law-list";
import { type listRequired } from "@zoonk/core/teams/required/list-required";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { AwardIcon, DownloadIcon, type LucideIcon, UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { Covered, CoveredBar } from "./covered";
import { LawIcon } from "./law-icon";
import { useEvery, useLawFrom, useLawOften } from "./use-rule-words";

type Seen = z.output<typeof listRequired.output>;
type Laws = z.output<typeof readLawList.output>["laws"];
type InCompany = { company: string };

const PERCENT = 100;
const READY_SHOWN = 2;

/**
 * How much of the training on this page people have, rounded down, so 100% is everybody. Never how much of a law:
 * there may be more to it than what's here.
 */
function GivenCovered({
  given: { all, done },
  next,
  today,
}: Pick<Seen, "given" | "next" | "today">) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <div className="flex flex-col gap-4">
      <span className="flex flex-wrap items-baseline gap-x-2.5">
        <BigQuantity>{`${Math.floor((done / all) * PERCENT)}%`}</BigQuantity>
        <span className="text-muted-foreground">
          {t({
            description:
              "After a big number, as in “96% of the training below”: how much of the training listed under it people took. Never say it's how much of a law is met.",
            message: "of the training below",
          })}
        </span>
      </span>
      <CoveredBar all={all} done={done} />
      {next && (
        <span className="text-muted-foreground text-sm">
          {next.day
            ? t({
                description:
                  "Under how much training was done: how many people are next, and by which day.",
                message: "Next: {count, plural, one {# person} other {# people}}, by {day}",
                values: {
                  count: next.people,
                  day: formatIsoDate({ isoDate: next.day, locale, role: "sentence", today }),
                },
              })
            : t({
                description: "Under how much training was done: how many people still have it.",
                message: "{count, plural, one {# person} other {# people}} to go",
                values: { count: next.people },
              })}
        </span>
      )}
    </div>
  );
}

/** Whose rule a training is: a law's, the company's, or its own course. */
function useWhoseRule() {
  const t = useExtracted();
  const from = useLawFrom();

  return ({
    card,
    isOrdered,
    taught,
  }: { card: LawCard | null } & Pick<
    Seen["trainings"][number],
    "isOrdered" | "taught"
  >): string => {
    if (!card) {
      return t({
        description: "Under a course a company made and asks its people to take.",
        message: "Your own course",
      });
    }

    if (taught === "inPerson") {
      return t({
        description: "Beside a training that a person has to teach, never a screen.",
        message: "Taught in person",
      });
    }

    if (!isOrdered) {
      return t({
        description: "Under a training no law orders: the company decided its people take it.",
        message: "Your rule",
      });
    }

    const place = from(card);

    return place
      ? t({
          description:
            "Under a training a law asks for. {place} is where, such as New York or Brazil.",
          message: "The law in {place}",
          values: { place },
        })
      : t({ description: "Under a training a law asks for.", message: "The law" });
  };
}

/** Where a training comes from, and how often: "The law in New York, every year". */
function useOrigin(): (training: Seen["trainings"][number]) => string {
  const originOf = useWhoseRule();
  const every = useEvery();
  const lawOften = useLawOften();

  return ({ all, cardId, everyMonths, isCompanysChoice, isOrdered, taught }) => {
    const card = cardId ? findLawCard(cardId) : null;
    // Until somebody has it, only its law can say how often.
    const often =
      card && all === 0 ? lawOften({ everyMonths, isCompanysChoice }) : every(everyMonths);

    return [originOf({ card, isOrdered, taught }), often].filter(Boolean).join(", ");
  };
}

function RequiredRow({
  company,
  today,
  training,
}: InCompany & { today: string; training: Seen["trainings"][number] }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const originOf = useOrigin();
  const { all, cardId, changesOn, done, id, isWaiting, title } = training;

  return (
    <ListRowLink end={<span className="hidden" />} href={getRequirementPath(company, id)}>
      <ListRowIcon>
        <LawIcon cardId={cardId} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription>
          {changesOn
            ? t({
                description: "Under a training whose law changes. {day} is a date.",
                message: "Its law changes on {day}",
                values: {
                  day: formatIsoDate({ isoDate: changesOn, locale, role: "sentence", today }),
                },
              })
            : originOf(training)}
        </ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>
        {isWaiting || all === 0 ? (
          <span className="font-sans text-sm">
            {isWaiting
              ? t({
                  description:
                    "Beside a law's course that can't be given yet, since the company has to say something first, such as its policy.",
                  message: "Needs your part",
                })
              : t({
                  description: "Beside a course the company set up and gave to nobody.",
                  message: "Not given yet",
                })}
          </span>
        ) : (
          <Covered all={all} done={done} />
        )}
      </ListRowTrailing>
    </ListRowLink>
  );
}

/** What's written already and not on the list, a couple of them. */
function ReadyToGive({ company, laws }: InCompany & { laws: Laws }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const ready = laws.filter(({ taught, trainingId }) => taught === "here" && !trainingId);

  if (ready.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description: "Title over mandatory courses that are written and nobody was given yet.",
            message: "Ready to give",
          })}
        </PageSectionTitle>
        <PageSectionDetail>
          {t("{count, plural, one {# course} other {# courses}}", { count: ready.length })}
        </PageSectionDetail>
      </PageSectionHeader>
      <ListGroup>
        {ready.slice(0, READY_SHOWN).map(({ cardId }) => {
          const card = findLawCard(cardId);

          return (
            card && (
              <ListRowLink href={getReadyLawPath(company, cardId)} key={cardId}>
                <ListRowIcon>
                  <LawIcon cardId={cardId} />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{readWords(card.name, locale)}</ListRowTitle>
                </ListRowContent>
                {hasLessons(card) && (
                  <ListRowTrailing>
                    {t("{count, plural, one {# lesson} other {# lessons}}", {
                      count: card.lessons.length,
                    })}
                  </ListRowTrailing>
                )}
              </ListRowLink>
            )
          );
        })}
      </ListGroup>
    </PageSection>
  );
}

function PlainRow({
  children,
  detail,
  href,
  icon: Icon,
}: {
  children: string;
  detail?: number;
  href: string;
  icon: LucideIcon;
}) {
  return (
    <ListRowLink href={href}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
      {detail !== undefined && <ListRowTrailing>{detail}</ListRowTrailing>}
    </ListRowLink>
  );
}

/** What there is to do with the records: check the ones people sent, hand them over, bring in the old ones. */
export function RecordRows({ company, sent }: InCompany & { sent: number }) {
  const t = useExtracted();

  return (
    <ListGroup>
      {sent > 0 && (
        <PlainRow detail={sent} href={getRequiredPath(company, "/certificates")} icon={AwardIcon}>
          {t({
            description:
              "Row that opens certificates people sent from other schools, for somebody to say if they count.",
            message: "Certificates to check",
          })}
        </PlainRow>
      )}
      <PlainRow href={getRequiredPath(company, "/inspector")} icon={DownloadIcon}>
        {t({
          description:
            "Row that opens what a company hands to a government inspector who asks for proof of training.",
          message: "Proof for an inspector",
        })}
      </PlainRow>
      <PlainRow href={getRequiredPath(company, "/past")} icon={UploadIcon}>
        {t({
          description: "Row that brings in what people were taught before the company used Zoonk.",
          message: "Training from before Zoonk",
        })}
      </PlainRow>
    </ListGroup>
  );
}

/** One number, then each thing that must be done, and what's ready to add. */
export function RequiredList({
  company,
  given,
  laws,
  next,
  sent,
  today,
  trainings,
}: InCompany & Seen & { laws: Laws; sent: number }) {
  return (
    <>
      {given.all > 0 && <GivenCovered given={given} next={next} today={today} />}
      <ListGroup>
        {trainings.map((training) => (
          <RequiredRow company={company} key={training.id} today={today} training={training} />
        ))}
      </ListGroup>
      <ReadyToGive company={company} laws={laws} />
      <RecordRows company={company} sent={sent} />
    </>
  );
}
