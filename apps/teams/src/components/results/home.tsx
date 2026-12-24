import { Faces } from "@/components/app/faces";
import { CourseBox } from "@/components/courses/course-box";
import { useDayWords } from "@/components/given/day";
import { NowCard } from "@/components/given/now-card";
import { getCompanyPath } from "@/lib/company-paths";
import { type seeHome } from "@zoonk/core/teams/results/see-home";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { Decisions } from "./decisions";
import { LearnedWeeks } from "./learned-weeks";

type SeenHome = z.output<typeof seeHome.output>;
type InCompany = { company: string };

const FACES = 5;

/** Whoever starts within a week, so nobody arrives to nothing. */
function NewPeople({
  company,
  day,
  people,
  today,
}: InCompany & NonNullable<SeenHome["newPeople"]> & { today: Date }) {
  const t = useExtracted();
  const words = useDayWords(today);

  return (
    <NowCard
      action={
        <LearnLink
          className={buttonVariants({ size: "lg" })}
          href={getCompanyPath(company, "/people")}
        >
          {t({
            description: "[button] Opens the people who are about to start.",
            message: "Check it",
          })}
        </LearnLink>
      }
    >
      <Faces more={people.length - FACES} people={people.slice(0, FACES)} size="lg" />
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-balance">
        {t({
          description: "New people at a company. {day} is a weekday, such as Monday.",
          message: "{count, plural, one {# person starts} other {# people start}} on {day}",
          values: { count: people.length, day: words(day, "sentence") },
        })}
      </h2>
    </NowCard>
  );
}

/** What needs a decision, or the box when nothing does, then how many people learned something. */
export function Home({ company, ...home }: InCompany & SeenHome) {
  const { decisions, more, newPeople, today, weeks } = home;
  const hasLearned = weeks.some((people) => people > 0);

  return (
    <>
      {newPeople && <NewPeople company={company} today={today} {...newPeople} />}
      {decisions.length > 0 && (
        <Decisions company={company} decisions={decisions} more={more} today={today} />
      )}
      {!newPeople && decisions.length === 0 && <CourseBox company={company} />}
      {hasLearned && <LearnedWeeks weeks={weeks} />}
    </>
  );
}
