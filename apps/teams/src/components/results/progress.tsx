import { getPersonPath, getProgressPath } from "@/lib/lead-paths";
import { WORK_STATES, type WorkState } from "@zoonk/core/teams/results/_utils/work-state";
import { type listProgress, type seeProgress } from "@zoonk/core/teams/results/see-progress";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useDayWords } from "../given/day";
import { StateMark } from "./state-mark";

type SeenProgress = z.output<typeof seeProgress.output>;
type InCompany = { company: string };

const FILL: Record<WorkState, string> = {
  done: "bg-success",
  notYet: "bg-surface-3",
  started: "bg-success/35",
};

/** Done, started, not yet. Each opens the names. */
export function Progress({
  company,
  done,
  isGoing,
  notYet,
  people,
  started,
  trainingId,
}: InCompany & SeenProgress) {
  const t = useExtracted();
  const counts: Record<WorkState, number> = { done, notYet, started };

  const words: Record<WorkState, string> = {
    done: t("{count, number} done", { count: done }),
    notYet: t("{count, number} not yet", { count: notYet }),
    started: t("{count, number} started", { count: started }),
  };

  if (people === 0) {
    return (
      <p className="text-title text-balance">
        {isGoing
          ? t({
              description: "A course was just given to a very large group. It takes a few minutes.",
              message: "On its way to everyone",
            })
          : t({ description: "A course nobody was given.", message: "Nobody has it yet" })}
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <h2>
        <BigQuantity>
          {t({
            description: "How many people finished a course, of everybody who has it: 9 of 12.",
            message: "{done, number} of {people, number}",
            values: { done, people },
          })}
        </BigQuantity>
      </h2>
      <MeterParts>
        {WORK_STATES.filter((state) => counts[state] > 0).map((state) => (
          <MeterPart className={FILL[state]} key={state} weight={counts[state]} />
        ))}
      </MeterParts>
      <ul className="-mx-2 flex flex-wrap">
        {WORK_STATES.filter((state) => counts[state] > 0).map((state) => (
          <li key={state}>
            <LearnLink
              className="text-muted-foreground hover:bg-muted hover:text-foreground flex h-9 items-center gap-2 rounded-lg px-2 text-sm"
              href={getProgressPath({ company, state, trainingId })}
            >
              <span
                aria-hidden="true"
                className={cn("size-2 rounded-full forced-color-adjust-none", FILL[state])}
              />
              {words[state]}
            </LearnLink>
          </li>
        ))}
      </ul>
      {isGoing && (
        <p className="text-muted-foreground text-sm" role="status">
          {t({
            description:
              "A course was just given to a very large group, and only some have it so far.",
            message: "Still reaching the others. It takes a few minutes.",
          })}
        </p>
      )}
    </section>
  );
}

/** The subjects most people get wrong at first: an order, no numbers, and never who. `action` is for the hardest. */
export function HardSubjects({
  action,
  hard,
}: Pick<SeenProgress, "hard"> & { action?: React.ReactNode }) {
  const t = useExtracted();

  return hard.length > 0 ? (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description:
              "Title over the subjects most people who took a course get wrong at first.",
            message: "What’s hard",
          })}
        </PageSectionTitle>
        <span className="text-muted-foreground text-sm">
          {t({
            description: "When what's hard for a team is counted again: each Monday.",
            message: "New on Mondays",
          })}
        </span>
      </PageSectionHeader>
      <ListGroup as="ol">
        {hard.map((subject, index) => (
          <li key={subject}>
            <ListRow className="items-center">
              <ListRowLeading className="text-muted-foreground font-mono text-xs">
                {index + 1}
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>{subject}</ListRowTitle>
              </ListRowContent>
              {index === 0 && action && <div className="py-1">{action}</div>}
            </ListRow>
          </li>
        ))}
      </ListGroup>
    </PageSection>
  ) : null;
}

/** Whether it helped, for five people or more, in the step most of them said. */
export function Helped({ helped }: Pick<SeenProgress, "helped">) {
  const t = useExtracted();

  const words = {
    nearly: t({
      description:
        "How many people said a course helped them at work, in words and never a number.",
      message: "About half said it helped at work",
    }),
    notYet: t({
      description:
        "How many people said a course helped them at work, in words and never a number.",
      message: "Few said it helped at work",
    }),
    yes: t({
      description:
        "How many people said a course helped them at work, in words and never a number.",
      message: "Most said it helped at work",
    }),
  };

  return helped ? <p className="text-muted-foreground text-sm">{words[helped]}</p> : null;
}

type Names = z.output<typeof listProgress.output>;

function NameDay({ person, today }: { person: Names["people"][number]; today: Date }) {
  const words = useDayWords(today);
  const day = person.doneOn ?? (person.dueOn && person.dueOn >= today ? person.dueOn : null);
  return day ? words(day) : null;
}

/** The day they signed, and which words: the ones the company put there on that day. */
function Signed({
  signed: { on, version },
  today,
}: {
  signed: NonNullable<Names["people"][number]["signed"]>;
  today: Date;
}) {
  const t = useExtracted();
  const words = useDayWords(today);

  return (
    <ListRowDescription>
      {t({
        description:
          "Under a person's name: the day they signed a company's document, and the day of the version they signed.",
        message: "Signed {day}, version of {version}",
        values: { day: words(on), version: words(version) },
      })}
    </ListRowDescription>
  );
}

/** Who is where in it, by name. */
export function ProgressNames({
  company,
  people,
  today,
}: InCompany & Pick<Names, "people" | "today">) {
  return (
    <ListGroup>
      {people.map((person) => (
        <ListRowLink href={getPersonPath(company, person.id)} key={person.id}>
          <ListRowLeading>
            <PersonAvatar person={person} />
          </ListRowLeading>
          <ListRowContent className={person.signed ? "py-2.5" : undefined}>
            <ListRowTitle>{person.name}</ListRowTitle>
            {person.signed && <Signed signed={person.signed} today={today} />}
          </ListRowContent>
          <ListRowTrailing>
            <NameDay person={person} today={today} />
            <StateMark state={person.state} />
          </ListRowTrailing>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
