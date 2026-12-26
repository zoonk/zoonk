import { Faces } from "@/components/app/faces";
import { ByDay } from "@/components/given/day";
import { NowCard } from "@/components/given/now-card";
import { getClassPath } from "@/lib/required-paths";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { latest } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { useStillHas } from "./use-still-has";

const FACES = 5;

/** In place of a message to whoever still has it, for what only a person can teach. The class opens with them ticked. */
export function ToTeach({
  company,
  isOnItsPage = false,
  thing: { dueOn, id, people, title },
  today,
}: {
  company: string;
  isOnItsPage?: boolean;
  thing: {
    dueOn: Date | null;
    id: string;
    people: readonly { dueOn: Date | null; id: string; name: string }[];
    title: string;
  };
  today: Date;
}) {
  const t = useExtracted();
  const stillHas = useStillHas()({ isOnItsPage, people, title });
  const [day, ...days] = people.flatMap((person) => person.dueOn ?? []);

  return (
    <NowCard
      action={
        <LearnLink
          className={buttonVariants({ size: "lg" })}
          href={getClassPath({ by: day ? latest(day, ...days) : null, company, trainingId: id })}
        >
          {t({
            description:
              "[navigation-action] Opens the page where somebody records a training a person taught in a room: the day, the place and who was there.",
            message: "Record a class",
          })}
        </LearnLink>
      }
    >
      <Faces more={people.length - FACES} people={people.slice(0, FACES)} size="lg" />
      {dueOn && (
        <Eyebrow>
          <ByDay day={dueOn} today={today} />
        </Eyebrow>
      )}
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-balance">{stillHas}</h2>
    </NowCard>
  );
}
