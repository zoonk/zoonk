import { useDayWords } from "@/components/given/day";
import { GivenIcon } from "@/components/given/given-icon";
import { GivenMenuSpace } from "@/components/given/given-menu";
import { useGivenTitle } from "@/components/given/given-title";
import { TheirGivenMenu } from "@/components/given/their-given-menu";
import { getFirstName } from "@/lib/first-name";
import { getGroupPath, getShownPath } from "@/lib/lead-paths";
import { getCertificatePath, getProofPhotoPath } from "@/lib/required-paths";
import { type seePerson } from "@zoonk/core/teams/results/see-person";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { AwardIcon, EyeOffIcon, MessagesSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { StateMark } from "./state-mark";

type SeenPerson = z.output<typeof seePerson.output>;
type Work = SeenPerson["works"][number];

/** The day it was finished or passed, or the day it's for. A day that went by isn't said. */
function WorkDay({ today, work: { doneOn, dueOn, passed } }: { today: Date; work: Work }) {
  const t = useExtracted();
  const words = useDayWords(today);

  if (doneOn) {
    const day = words(doneOn);

    return passed === "passed"
      ? t({
          description: "At the end of a row: the day somebody passed a test, such as Jan 5.",
          message: "passed {day}",
          values: { day },
        })
      : t({
          description:
            "[finished-day] At the end of a row: the day somebody finished a course, such as Nov 12.",
          message: "finished {day}",
          values: { day },
        });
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
  /** What the row ends with. `space` keeps a menu's room, for a list where another row has one. */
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

/** Beside somebody's name, while they're out. */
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

/** The teams somebody is in, and whether they're away, under their name. */
export function PersonFacts({
  awayUntil,
  company,
  groups,
  isAway,
  lastDay,
  today,
}: Pick<SeenPerson, "awayUntil" | "groups" | "isAway" | "today"> & {
  company: string;
  /** Once whoever runs the company set it. */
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

/** One of ours opens its page, and one from another school its photo. */
function CertificateRow({
  certificate: { code, hasFile, id, title, validUntil },
  company,
  hasLinks,
  today,
}: {
  certificate: SeenPerson["certificates"][number];
  company: string;
  /** Others in the list open. */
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

/** What was given and when it was done. Nothing about how. */
export function Person({
  certificates,
  company,
  name,
  runs,
  shown,
  today,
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
        {works.length > 0 ? (
          <ListGroup>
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
      <p className="text-muted-foreground flex items-center gap-3 text-sm">
        <EyeOffIcon aria-hidden="true" className="size-4 shrink-0" />
        {t({
          description:
            "At the end of a person's page, for whoever leads them. {name} is that person's first name.",
          message: "Only {name} sees the wrong answers and the other practices",
          values: { name: firstName },
        })}
      </p>
    </>
  );
}
