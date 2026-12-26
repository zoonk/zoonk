import { PayrollRows } from "@/components/hours/payroll-rows";
import { Covered } from "@/components/required/covered";
import { getCompanyPath } from "@/lib/company-paths";
import { getTrainingPath } from "@/lib/lead-paths";
import { getRequiredPath } from "@/lib/required-paths";
import { getThingPath } from "@/lib/send-paths";
import { type seeResults } from "@zoonk/core/teams/results/see-results";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { ClockIcon, type LucideIcon, MessagesSquareIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type SeenResults = z.output<typeof seeResults.output>;
type Step = NonNullable<SeenResults["rows"][number]["steps"][number]>;

const MINUTES_PER_HOUR = 60;

const STEP_CLASS: Record<Step, string> = {
  nearly: "bg-success/25",
  notYet: "ring-border ring-1 ring-inset",
  yes: "bg-success/60",
};

function TeamHead({ children }: { children: string }) {
  return (
    <th
      className="text-muted-foreground w-20 truncate pb-1 text-start text-xs font-medium sm:text-sm"
      scope="col"
    >
      {children}
    </th>
  );
}

function CourseSteps({
  company,
  row: { steps, title, trainingId },
  teams,
  words,
}: {
  company: string;
  row: SeenResults["rows"][number];
  teams: SeenResults["teams"];
  words: Record<Step, string>;
}) {
  return (
    <tr>
      <th className="pe-2 text-start text-sm font-medium" scope="row">
        <LearnLink className="hover:underline" href={getTrainingPath(company, trainingId)}>
          {title}
        </LearnLink>
      </th>
      {steps.map((step, index) => (
        <td className="h-14 p-0" key={teams[index]?.id}>
          <span
            className={cn(
              "text-2xs flex h-full items-end rounded-xl p-2 leading-3 font-medium sm:p-3 sm:text-xs",
              step ? STEP_CLASS[step] : "bg-muted/50",
            )}
          >
            {step && words[step]}
          </span>
        </td>
      ))}
    </tr>
  );
}

/** Three steps and no percent: a number that moves the day after somebody practiced would name them. */
function TeamsKnow({
  company,
  rows,
  teams,
}: { company: string } & Pick<SeenResults, "rows" | "teams">) {
  const t = useExtracted();

  const words: Record<Step, string> = {
    nearly: t({
      description: "How much a team knows of a subject: most of it.",
      message: "Nearly",
    }),
    notYet: t({
      description: "[goal-status] How much a team knows of a subject: too little.",
      id: "notYet",
      message: "Not yet",
    }),
    yes: t({
      description: "[pass-option] How much a team knows of a subject: all they need.",
      message: "Yes",
    }),
  };

  return (
    <PageSection className="gap-4">
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description: "Title of a table of teams across and courses down.",
            message: "What each team knows",
          })}
        </PageSectionTitle>
        <span className="text-muted-foreground text-sm">
          {t({
            description: "When what's hard for a team is counted again: each Monday.",
            message: "New on Mondays",
          })}
        </span>
      </PageSectionHeader>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max table-fixed border-separate border-spacing-1.5 sm:border-spacing-2">
          <thead>
            <tr>
              <td className="w-28 sm:w-40" />
              {teams.map(({ id, name }) => (
                <TeamHead key={id}>{name}</TeamHead>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <CourseSteps
                company={company}
                key={row.trainingId}
                row={row}
                teams={teams}
                words={words}
              />
            ))}
          </tbody>
        </table>
      </div>
    </PageSection>
  );
}

type Counted = Pick<SeenResults, "learned" | "minutes" | "toGo">;

/** Nobody did anything that's counted yet. */
function isUncounted({ learned, minutes, rows, toGo }: SeenResults): boolean {
  return learned === 0 && minutes === 0 && toGo === 0 && rows.length === 0;
}

export function isEmpty(seen: SeenResults): boolean {
  return isUncounted(seen) && seen.practices.length === 0;
}

function useMinutes(): (minutes: number) => string {
  const t = useExtracted();

  return (minutes) =>
    minutes < MINUTES_PER_HOUR
      ? t("{count, plural, one {# minute} other {# minutes}}", { count: minutes })
      : t("{count, plural, one {# hour} other {# hours}}", {
          count: Math.round(minutes / MINUTES_PER_HOUR),
        });
}

function Lead({ company, learned, toGo }: { company: string } & Omit<Counted, "minutes">) {
  const t = useExtracted();

  const people = (count: number) =>
    t("{count, plural, one {# person} other {# people}}", { count });

  if (toGo === 0) {
    return (
      <p className="flex flex-wrap items-baseline gap-x-2.5">
        <BigQuantity>{people(learned)}</BigQuantity>
        <span className="text-muted-foreground">
          {t({
            description:
              "After a big number of people, as in “86 people learned in the last 30 days”.",
            message: "learned in the last 30 days",
          })}
        </span>
      </p>
    );
  }

  return (
    <LearnLink
      className="group flex min-h-11 w-fit flex-wrap items-baseline gap-x-2.5"
      href={getRequiredPath(company)}
    >
      <BigQuantity>{people(toGo)}</BigQuantity>
      <span className="text-muted-foreground group-hover:text-foreground flex items-center gap-1 transition-colors">
        {t({
          description:
            "After a big number of people, as in “13 people have required training to do”. It opens the list of it.",
          message:
            "{count, plural, one {has required training to do} other {have required training to do}}",
          values: { count: toGo },
        })}
        <RowChevron />
      </span>
    </LearnLink>
  );
}

function CountRow({
  children,
  icon: Icon,
  value,
}: {
  children: string;
  icon: LucideIcon;
  value: string;
}) {
  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>{value}</ListRowTrailing>
    </ListRow>
  );
}

function Counts({
  company,
  learned,
  minutes,
  openedOn,
  toGo,
  today,
}: { company: string; openedOn: Date; today: Date } & Counted) {
  const t = useExtracted();
  const toMinutes = useMinutes();

  return (
    <ListGroup>
      {toGo > 0 && (
        <CountRow
          icon={UsersIcon}
          value={t("{count, plural, one {# person} other {# people}}", { count: learned })}
        >
          {t({
            description: "Beside how many people learned something at a company lately.",
            message: "Learners in the last 30 days",
          })}
        </CountRow>
      )}
      <CountRow icon={ClockIcon} value={toMinutes(minutes)}>
        {t({
          description:
            "Beside how much training with a date people finished lately, which is paid work.",
          message: "Paid training in the last 30 days",
        })}
      </CountRow>
      <PayrollRows company={company} openedOn={openedOn} today={today} />
    </ListGroup>
  );
}

function GivenPractices({
  company,
  practices,
}: { company: string } & Pick<SeenResults, "practices">) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over conversations a company gave its people to practice.",
          message: "Practice you gave",
        })}
      </PageSectionTitle>
      <ListGroup>
        {practices.map(({ done, people, situationId, title }) => (
          <ListRowLink
            href={getCompanyPath(company, getThingPath({ kind: "situation", situationId }))}
            key={situationId}
          >
            <ListRowIcon>
              <MessagesSquareIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {people === 0 ? (
                t({ description: "A course nobody was given.", message: "Nobody has it yet" })
              ) : (
                <Covered all={people} done={done} />
              )}
            </ListRowTrailing>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Never a person's name. */
export function Results({ company, ...seen }: { company: string } & SeenResults) {
  const { practices, rows, teams, ...counted } = seen;

  return (
    <>
      {!isUncounted(seen) && (
        <>
          <Lead company={company} {...counted} />
          <Counts company={company} {...counted} />
        </>
      )}
      {practices.length > 0 && <GivenPractices company={company} practices={practices} />}
      {rows.length > 0 && <TeamsKnow company={company} rows={rows} teams={teams} />}
    </>
  );
}
