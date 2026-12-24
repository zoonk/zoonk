import { getPersonPath, getProgressPath } from "@/lib/lead-paths";
import { WORK_STATES, type WorkState } from "@zoonk/core/teams/results/_utils/work-state";
import { type listProgress, type seeProgress } from "@zoonk/core/teams/results/see-progress";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowNumber,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { cn } from "@zoonk/ui/lib/utils";
import { RefreshCwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useDayWords } from "../given/day";
import { Signed } from "./signed";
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
    done: t({
      description: "[people-count] Beside a course: how many people finished it.",
      message: "{count, plural, one {# done} other {# done}}",
      values: { count: done },
    }),
    notYet: t({
      description: "Beside a course: how many people haven’t begun it.",
      message: "{count, plural, one {# not yet} other {# not yet}}",
      values: { count: notYet },
    }),
    started: t({
      description: "Beside a course: how many people began it and haven’t finished.",
      message: "{count, plural, one {# started} other {# started}}",
      values: { count: started },
    }),
  };

  if (people === 0) {
    return (
      <p className="text-title text-balance">
        {isGoing
          ? t({
              description: "A course was just given to a very large group. It takes a few minutes.",
              message: "On its way",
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
              className="text-muted-foreground hover:bg-muted hover:text-foreground flex h-11 items-center gap-2 rounded-lg px-2 text-sm sm:h-9"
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

/** What changed last, and how many know. Once everybody does, how long it took. Its names are one press away. */
export function News({
  company,
  news,
  trainingId,
}: InCompany & Pick<SeenProgress, "news" | "trainingId">) {
  const t = useExtracted();

  if (!news) {
    return null;
  }

  const { days, done, people, words } = news;

  return (
    <ListGroup>
      <ListRowLink href={getProgressPath({ about: "news", company, trainingId })}>
        <ListRowIcon>
          <RefreshCwIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {days === null
              ? t({
                  description:
                    "How many people read what changed in a course they took, of everybody who was told: 7 of 9.",
                  message: "{done, number} of {people, number} know what changed",
                  values: { done, people },
                })
              : t({
                  description:
                    "How long it took until everybody who took a course read what changed in it.",
                  message:
                    "{days, plural, =0 {Everyone knew the same day} one {Everyone knew in # day} other {Everyone knew in # days}}",
                  values: { days },
                })}
          </ListRowTitle>
          <ListRowDescription>{words}</ListRowDescription>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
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
              <ListRowNumber>{index + 1}</ListRowNumber>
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

const FIRST_SAID = 5;

function SaidRows({ said }: Pick<SeenProgress, "said">) {
  return (
    <ListGroup as="ul">
      {said.map((words) => (
        <li key={words}>
          <ListRow>
            <ListRowContent>
              <ListRowTitle className="font-normal whitespace-pre-line">{words}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        </li>
      ))}
    </ListGroup>
  );
}

/** What people wrote when it ended, in no order and with no name or day. */
export function Said({ said }: Pick<SeenProgress, "said">) {
  const t = useExtracted();

  return said.length > 0 ? (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over what people wrote about a course when it ended, with no names.",
          message: "What would make it better",
        })}
      </PageSectionTitle>
      <SaidRows said={said.slice(0, FIRST_SAID)} />
      {said.length > FIRST_SAID && (
        <QuietDisclosure
          label={t("{count, plural, one {# more} other {# more}}", {
            count: said.length - FIRST_SAID,
          })}
        >
          <SaidRows said={said.slice(FIRST_SAID)} />
        </QuietDisclosure>
      )}
    </PageSection>
  ) : null;
}

type Names = z.output<typeof listProgress.output>;

function NameDay({ person, today }: { person: Names["people"][number]; today: Date }) {
  const words = useDayWords(today);
  const day = person.doneOn ?? (person.dueOn && person.dueOn >= today ? person.dueOn : null);
  return day ? words(day) : null;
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
          <ListRowContent>
            <ListRowTitle>{person.name}</ListRowTitle>
            {person.signed && <Signed {...person.signed} />}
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
