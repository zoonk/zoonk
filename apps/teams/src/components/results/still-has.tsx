import { Faces } from "@/components/app/faces";
import { ByDay } from "@/components/given/day";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { useStillHas } from "./use-still-has";

const FACES = 5;

/** At the top of a card about whoever hasn't finished something: who, by when and what. */
export function StillHas({
  dueOn,
  isOnItsPage,
  people,
  title,
  today,
}: {
  dueOn: Date | null;
  isOnItsPage: boolean;
  people: readonly { id: string; name: string }[];
  title: string;
  today: Date;
}) {
  const toWords = useStillHas();

  return (
    <>
      <Faces more={people.length - FACES} people={people.slice(0, FACES)} size="lg" />
      {dueOn && (
        <Eyebrow>
          <ByDay day={dueOn} today={today} />
        </Eyebrow>
      )}
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-balance">
        {toWords({ isOnItsPage, people, title })}
      </h2>
    </>
  );
}
