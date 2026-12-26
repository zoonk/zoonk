import { useDayWords } from "@/components/given/day";
import { GivenIcon } from "@/components/given/given-icon";
import { GivenMenuSpace } from "@/components/given/given-menu";
import { useGivenTitle } from "@/components/given/given-title";
import { TheirGivenMenu } from "@/components/given/their-given-menu";
import { QuietLine } from "@/components/practice/practice-parts";
import { getGroupPath, getShownPath } from "@/lib/lead-paths";
import { getCertificatePath, getProofPhotoPath } from "@/lib/required-paths";
import { type seePerson } from "@zoonk/core/teams/results/see-person";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { getFirstName } from "@zoonk/utils/first-name";
import { AwardIcon, EyeOffIcon, MessagesSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { StateMark } from "./state-mark";

type SeenPerson = z.output<typeof seePerson.output>;
type Work = SeenPerson["works"][number];

/** Its mark says when it's done, so that day stands alone. A day that went by isn't said. */
function WorkDay({ today, work: { doneOn, dueOn } }: { today: Date; work: Work }) {
  const t = useExtracted();
  const words = useDayWords(today);

  if (doneOn) {
    return words(doneOn);
  }

  return dueOn && dueOn >= today
    ? t({
        description:
          "At the end of a row: the day something is for. {day} is a weekday or a date, such as Jan 15.",
        message: "by {day}",
        values: { day: words(dueOn) },
      })
    : null;
}

/** What's done is done, a first month is changed in it, and what everybody has is for whoever runs the company. */
function canChange({ by, doneOn }: Work, runs: boolean): boolean {
  return !doneOn && by !== "firstMonth" && (runs || by !== "everyone");
}

function WorkRow({
  company,
  end,
  name,
  today,
  work,
}: {
  company: string;
  /** `space` keeps a menu's room, for a list where another row has one. */
  end: "menu" | "space" | null;
  name: string;
  today: Date;
  work: Work;
}) {
  const titleOf = useGivenTitle();
  const title = titleOf(work);

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <GivenIcon isRequired={work.isRequired} kind={work.kind} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        <WorkDay today={today} work={work} />
        <StateMark state={work.state} />
      </ListRowTrailing>
      {end === "space" && <GivenMenuSpace />}
      {end === "menu" && (
        <TheirGivenMenu
          company={company}
          hasDay={work.kind !== "language"}
          name={name}
          title={title}
          today={today}
          work={{ ...work, isStarted: work.state === "started" }}
        />
      )}
    </ListRow>
  );
}

export function AwayUntil({ awayUntil, today }: Pick<SeenPerson, "awayUntil" | "today">) {
  const t = useExtracted();
  const words = useDayWords(today);

  return (
    <span>
      {awayUntil
        ? t({
            description: "Beside a person's name. {day} is a weekday or a date.",
            message: "Away until {day}",
            values: { day: words(awayUntil) },
          })
        : t({ description: "Beside a person's name: they're on leave.", message: "Away" })}
    </span>
  );
}

export function PersonFacts({
  awayUntil,
  company,
  groups,
  isAway,
  lastDay,
  today,
}: Pick<SeenPerson, "awayUntil" | "groups" | "isAway" | "today"> & {
  company: string;
  lastDay: string | null;
}) {
  const t = useExtracted();
  const words = useDayWords(today);

  return (
    <>
      {groups.map(({ id, name }) => (
        <LearnLink
          className="hit-area hover:text-foreground relative hover:underline"
          href={getGroupPath(company, id)}
          key={id}
        >
          {name}
        </LearnLink>
      ))}
      {isAway && <AwayUntil awayUntil={awayUntil} today={today} />}
      {lastDay && (
        <span>
          {t({
            description: "Beside the name of somebody who is leaving the company. {day} is a date.",
            message: "Last day {day}",
            values: { day: words(new Date(lastDay)) },
          })}
        </span>
      )}
    </>
  );
}

function CertificateRow({
  certificate: { code, hasFile, id, isFromBefore, title, validUntil },
  company,
  hasLinks,
  today,
}: {
  certificate: SeenPerson["certificates"][number];
  company: string;
  hasLinks: boolean;
  today: Date;
}) {
  const t = useExtracted();
  const words = useDayWords(today);

  const row = (
    <>
      <ListRowIcon>
        <AwardIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {isFromBefore && (
          <ListRowDescription>
            {t({
              description:
                "What a record of training shows: it's from before the company used Zoonk.",
              message: "From before Zoonk",
            })}
          </ListRowDescription>
        )}
      </ListRowContent>
      {validUntil && (
        <ListRowTrailing>
          {t({
            description: "At the end of a certificate's row. {day} is a date.",
            message: "until {day}",
            values: { day: words(validUntil) },
          })}
        </ListRowTrailing>
      )}
    </>
  );

  if (code) {
    return <ListRowLink href={getCertificatePath(code)}>{row}</ListRowLink>;
  }

  return hasFile ? (
    <a
      className={LIST_ROW_INTERACTIVE_CLASS}
      href={getProofPhotoPath({ company, proofId: id })}
      rel="noreferrer"
      target="_blank"
    >
      {row}
      <RowChevron />
    </a>
  ) : (
    <ListRow>
      {row}
      {hasLinks && <ListRowChevronSpace />}
    </ListRow>
  );
}

/** What somebody gets the day they start. */
function WaitRow({
  firstDay,
  hasSpace,
  today,
  wait,
}: {
  firstDay: Date | null;
  hasSpace: boolean;
  today: Date;
  wait: SeenPerson["waits"][number];
}) {
  const t = useExtracted();
  const titleOf = useGivenTitle();
  const words = useDayWords(today);

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <GivenIcon isRequired={wait.isRequired} kind={wait.kind} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{titleOf(wait)}</ListRowTitle>
      </ListRowContent>
      {firstDay && (
        <ListRowTrailing>
          {t({
            description:
              "At the end of a row: somebody who hasn't started yet gets this on their first day. {day} is a weekday or a date, such as Mon or Jan 4.",
            message: "from {day}",
            values: { day: words(firstDay) },
          })}
        </ListRowTrailing>
      )}
      {hasSpace && <GivenMenuSpace />}
    </ListRow>
  );
}

/** Only what was given and when it was done, never how it went. */
export function Person({
  certificates,
  company,
  firstDay,
  name,
  runs,
  shown,
  today,
  waits,
  works,
}: SeenPerson & { company: string; runs: boolean }) {
  const t = useExtracted();
  const firstName = getFirstName(name);
  const otherEnd = works.some((work) => canChange(work, runs)) ? "space" : null;

  return (
    <>
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Title of the list of everything somebody was given to do.",
            message: "Given",
          })}
        </PageSectionTitle>
        {works.length + waits.length > 0 ? (
          <ListGroup>
            {waits.map((wait) => (
              <WaitRow
                firstDay={firstDay}
                hasSpace={otherEnd !== null}
                key={wait.id}
                wait={wait}
                today={today}
              />
            ))}
            {works.map((work) => (
              <WorkRow
                company={company}
                end={canChange(work, runs) ? "menu" : otherEnd}
                key={work.id}
                name={name}
                today={today}
                work={work}
              />
            ))}
          </ListGroup>
        ) : (
          <p className="text-muted-foreground text-sm">{t("Nothing yet")}</p>
        )}
      </PageSection>
      {shown.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "Title over the practice somebody picked to show. {name} is their first name.",
              message: "What {name} picked for you",
              values: { name: firstName },
            })}
          </PageSectionTitle>
          <ListGroup>
            {shown.map(({ id, title }) => (
              <ListRowLink href={getShownPath({ company, from: "person", shownId: id })} key={id}>
                <ListRowIcon>
                  <MessagesSquareIcon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>
                    {title ?? t({ description: "A practice with no name.", message: "A practice" })}
                  </ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {certificates.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Certificates")}</PageSectionTitle>
          <ListGroup>
            {certificates.map((certificate) => (
              <CertificateRow
                certificate={certificate}
                company={company}
                hasLinks={certificates.some(({ code, hasFile }) => code || hasFile)}
                key={certificate.id}
                today={today}
              />
            ))}
          </ListGroup>
        </PageSection>
      )}
      <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>
        {t({
          description:
            "At the end of a person's page, for whoever leads them. {name} is that person's first name.",
          message: "Only {name} sees the wrong answers and the other practices",
          values: { name: firstName },
        })}
      </QuietLine>
    </>
  );
}
