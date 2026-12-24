import { useDayWords } from "@/components/given/day";
import { GivenIcon } from "@/components/given/given-icon";
import { useGivenTitle } from "@/components/given/given-title";
import { getGroupPath, getShownPath } from "@/lib/lead-paths";
import { type seePerson } from "@zoonk/core/teams/results/see-person";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { AwardIcon, LockIcon, MessagesSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { StateMark } from "./state-mark";

type SeenPerson = z.output<typeof seePerson.output>;
type Work = SeenPerson["works"][number];

/** "Ana Souza" is Ana, beside what's Ana's. */
export function getFirstName(name: string): string {
  return name.trim().split(/\s+/u)[0] ?? name;
}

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
          description: "At the end of a row: the day somebody finished a course, such as Nov 12.",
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

function WorkRow({ today, work }: { today: Date; work: Work }) {
  const titleOf = useGivenTitle();

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <GivenIcon isRequired={work.isRequired} kind={work.kind} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{titleOf(work)}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        <WorkDay today={today} work={work} />
        <StateMark state={work.state} />
      </ListRowTrailing>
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
          className="hover:text-foreground hover:underline"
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

/** What was given and when it was done. Nothing about how. */
export function Person({
  certificates,
  company,
  name,
  shown,
  today,
  works,
}: SeenPerson & { company: string }) {
  const t = useExtracted();
  const words = useDayWords(today);
  const firstName = getFirstName(name);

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
              <WorkRow key={work.id} today={today} work={work} />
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
              <ListRowLink href={getShownPath(company, id)} key={id}>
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
            {certificates.map(({ id, title, validUntil }) => (
              <ListRow key={id}>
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
              </ListRow>
            ))}
          </ListGroup>
        </PageSection>
      )}
      <p className="text-muted-foreground flex items-center gap-3 text-sm">
        <LockIcon aria-hidden="true" className="size-4 shrink-0" />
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
