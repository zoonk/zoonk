import { Faces } from "@/components/app/faces";
import { CourseBox } from "@/components/courses/course-box";
import { useDayWords } from "@/components/given/day";
import { NowCard } from "@/components/given/now-card";
import { getCompanyPath } from "@/lib/company-paths";
import { getPersonPath } from "@/lib/lead-paths";
import { type seeHome } from "@zoonk/core/teams/results/see-home";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { Decisions, type OwnParts } from "./decisions";
import { LearnedWeeks } from "./learned-weeks";
import { PersonLink } from "./person-link";

type SeenHome = z.output<typeof seeHome.output>;
type NewPeopleSeen = NonNullable<SeenHome["newPeople"]>;
type InCompany = { company: string };

const MOST_NAMES = 5;

function NewPerson({
  company,
  day,
  person,
}: InCompany & { day: string; person: NewPeopleSeen["people"][number] }) {
  const t = useExtracted();

  return (
    <NowCard
      action={
        <LearnLink
          className={buttonVariants({ size: "lg" })}
          href={getPersonPath(company, person.id)}
        >
          {t({
            description:
              "A button. Opens the page of somebody about to start, with what they'll get. {name} is that person.",
            message: "Open {name}’s page",
            values: { name: getFirstName(person.name) },
          })}
        </LearnLink>
      }
    >
      <Faces people={[person]} size="lg" />
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-balance">
        {t({
          description:
            "Somebody new at a company. {name} is that person and {day} a weekday, such as Monday.",
          message: "{name} starts on {day}",
          values: { day, name: person.name },
        })}
      </h2>
    </NowCard>
  );
}

function NewPeople({
  company,
  day: startsOn,
  people,
  today,
}: InCompany & NewPeopleSeen & { today: Date }) {
  const t = useExtracted();
  const words = useDayWords(today);
  const day = words(startsOn, "sentence");
  const [first, second] = people;

  if (first && !second) {
    return <NewPerson company={company} day={day} person={first} />;
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-balance">
        {t({
          description: "New people at a company. {day} is a weekday, such as Monday.",
          message: "{count, plural, one {# person starts} other {# people start}} on {day}",
          values: { count: people.length, day },
        })}
      </h2>
      <ListGroup>
        {people.slice(0, MOST_NAMES).map((person) => (
          <PersonLink company={company} key={person.id} person={person} />
        ))}
      </ListGroup>
      {people.length > MOST_NAMES && (
        <LearnLink
          className={cn(buttonVariants({ variant: "outline" }), "self-start")}
          href={getCompanyPath(company, "/people")}
        >
          {t({
            description: "A button. Opens the page with everybody at a company.",
            message: "Open People",
          })}
        </LearnLink>
      )}
    </section>
  );
}

export function Home({ company, own, ...home }: InCompany & SeenHome & { own: OwnParts }) {
  const { decisions, more, newPeople, today, weeks } = home;
  const hasLearned = weeks.some((people) => people > 0);

  return (
    <>
      {newPeople && <NewPeople company={company} today={today} {...newPeople} />}
      {decisions.length > 0 && (
        <Decisions company={company} decisions={decisions} more={more} own={own} today={today} />
      )}
      {!newPeople && decisions.length === 0 && <CourseBox company={company} />}
      {hasLearned && <LearnedWeeks weeks={weeks} />}
    </>
  );
}
