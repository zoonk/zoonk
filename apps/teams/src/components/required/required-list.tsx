import { readWords } from "@/lib/read-words";
import {
  getReadyLawPath,
  getRequiredPath,
  getRequirementPath,
  withFrom,
} from "@/lib/required-paths";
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
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PageSectionLink } from "@zoonk/learn/_components/page-section-link";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { AwardIcon, DownloadIcon, type LucideIcon, UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { AskedRow } from "./asked-row";
import { Covered } from "./covered";
import { LawIcon } from "./law-icon";
import { LooseTrainings } from "./loose-trainings";
import { useNoCourseLabel } from "./no-course";
import { useEvery, useLawOften } from "./use-rule-words";

type Seen = z.output<typeof listRequired.output>;
type Laws = z.output<typeof readLawList.output>["laws"];
type InCompany = { company: string };

const READY_SHOWN = 2;

/** Never how much of a law is met: there may be more to it than what's here. */
function NextPeople({
  next: { day, isLate, people },
  today,
}: { next: NonNullable<Seen["next"]> } & Pick<Seen, "today">) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <p className="flex flex-wrap items-baseline gap-x-2.5">
      <BigQuantity>
        {t("{count, plural, one {# person} other {# people}}", { count: people })}
      </BigQuantity>
      <span className="text-muted-foreground">
        {day &&
          isLate &&
          t({
            description:
              "After a big number of people who still have a training whose day passed, as in “13 people late since January 5”. {day} is a date.",
            message: "late since {day}",
            values: { day: formatIsoDate({ isoDate: day, locale, role: "sentence", today }) },
          })}
        {!isLate &&
          (day
            ? t({
                description:
                  "After a big number of people who still have a training, as in “13 people by January 5”. {day} is a date.",
                message: "by {day}",
                values: { day: formatIsoDate({ isoDate: day, locale, role: "sentence", today }) },
              })
            : t({
                description:
                  "After a big number of people who still have a training with no day, as in “13 people to go”.",
                message: "to go",
              }))}
      </span>
    </p>
  );
}

function useWhoseRule() {
  const t = useExtracted();
  const noCourse = useNoCourseLabel();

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

    if (taught !== "here") {
      return noCourse(taught);
    }

    if (!isOrdered) {
      return t({
        description: "Under a training no law orders: the company decided its people take it.",
        message: "Your rule",
      });
    }

    return t({
      description: "Under a training a law asks for, before how often, as in “By law, every year”.",
      message: "By law",
    });
  };
}

function useOrigin(): (training: Seen["trainings"][number]) => string {
  const originOf = useWhoseRule();
  const every = useEvery();
  const lawOften = useLawOften();

  return ({ all, cardId, everyMonths, isOrdered, monthsAtFirst, often: kind, taught }) => {
    const card = cardId ? findLawCard(cardId) : null;

    const often =
      card && (isOrdered || all === 0)
        ? lawOften({ everyMonths, monthsAtFirst, often: kind })
        : every(everyMonths);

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
    <ListRowLink href={getRequirementPath(company, id)}>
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
      {isWaiting || all === 0 ? (
        <ListRowTrailing>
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
        </ListRowTrailing>
      ) : (
        <ListRowTrailing>
          <Covered all={all} done={done} />
        </ListRowTrailing>
      )}
    </ListRowLink>
  );
}

export function ReadyToGive({ company, laws }: InCompany & { laws: Laws }) {
  const t = useExtracted();
  const locale = useAppLocale();

  // The list has what a law orders first.
  const ready = laws.filter(
    ({ isUnsure, taught, trainingId }) => !isUnsure && taught === "here" && !trainingId,
  );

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
        {ready.length > READY_SHOWN && (
          <PageSectionLink href={getRequiredPath(company, "/library")}>
            {t("{count, plural, one {# course} other {# courses}}", { count: ready.length })}
          </PageSectionLink>
        )}
      </PageSectionHeader>
      <ListGroup>
        {ready.slice(0, READY_SHOWN).map(({ cardId }) => {
          const card = findLawCard(cardId);

          return (
            card && (
              <ListRowLink
                href={withFrom(getReadyLawPath(company, cardId), "required")}
                key={cardId}
              >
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

export function RequiredList({
  company,
  laws,
  loose,
  next,
  sent,
  today,
  trainings,
}: InCompany & Omit<Seen, "given"> & { laws: Laws; sent: number }) {
  return (
    <>
      {next && <NextPeople next={next} today={today} />}
      <ListGroup>
        {trainings.map((training) => (
          <RequiredRow company={company} key={training.id} today={today} training={training} />
        ))}
      </ListGroup>
      <AskedRow company={company} laws={laws} />
      <LooseTrainings company={company} loose={loose} today={today} />
      <ReadyToGive company={company} laws={laws} />
      <RecordRows company={company} sent={sent} />
    </>
  );
}
