import { getTrainingPath } from "@/lib/lead-paths";
import { type seeResults } from "@zoonk/core/teams/results/see-results";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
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

function Fact({ children, value }: { children: React.ReactNode; value: string }) {
  return (
    <span className="flex flex-col gap-1">
      <BigQuantity className="text-2xl sm:text-3xl">{value}</BigQuantity>
      <span className="text-muted-foreground text-sm">{children}</span>
    </span>
  );
}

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
              "flex h-full items-end rounded-xl p-2 text-[11px] leading-3 font-medium sm:p-3 sm:text-xs",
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
      description: "How much a team knows of a subject: too little.",
      message: "Not yet",
    }),
    yes: t({ description: "How much a team knows of a subject: all they need.", message: "Yes" }),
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

/** What each team knows, in three steps. Never a person's name, and never a team of four. */
export function Results({
  company,
  learned,
  minutes,
  rows,
  teams,
  toGo,
}: { company: string } & SeenResults) {
  const t = useExtracted();

  return (
    <>
      <div className="grid grid-cols-3 gap-6">
        <Fact
          value={t({
            description: "People who still have something a law asks for, as a big number.",
            message: "{count, number} to go",
            values: { count: toGo },
          })}
        >
          {t({
            description: "Under a count of people, as in 7 to go.",
            message: "on required training",
          })}
        </Fact>
        <Fact value={t("{count, plural, one {# person} other {# people}}", { count: learned })}>
          {t({
            description: "Under a count of people, as in 86 people.",
            message: "learned in the last 30 days",
          })}
        </Fact>
        <Fact
          value={
            minutes < MINUTES_PER_HOUR
              ? t("{count, plural, one {# minute} other {# minutes}}", { count: minutes })
              : t("{count, plural, one {# hour} other {# hours}}", {
                  count: Math.round(minutes / MINUTES_PER_HOUR),
                })
          }
        >
          {t({
            description: "Under a count of hours, as in 61 hours.",
            message: "of paid training",
          })}
        </Fact>
      </div>
      {rows.length > 0 ? (
        <TeamsKnow company={company} rows={rows} teams={teams} />
      ) : (
        <p className="text-muted-foreground max-w-prose text-sm">
          {t({
            description:
              "Where a table of what each team knows will be. It leaves out small teams.",
            message:
              "What each team knows shows here on a Monday, once five people of a team finish the same course.",
          })}
        </p>
      )}
    </>
  );
}
