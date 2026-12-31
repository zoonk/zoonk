import { toFacePerson } from "@/components/look/to-face-person";
import { getPersonPath } from "@/lib/lead-paths";
import { type seeWhoPracticed } from "@zoonk/core/practice/see-team";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { type z } from "zod";

const big = (words: React.ReactNode) => (
  <span className="me-1 text-4xl leading-none font-semibold tracking-tight tabular-nums">
    {words}
  </span>
);

/** Who had the conversation, of everybody it was given to. Never how it went. */
export function WhoTried({
  company,
  done,
  given,
  people,
}: Pick<z.output<typeof seeWhoPracticed.output>, "done" | "given" | "people"> & {
  company: string;
}) {
  const t = useExtracted();

  if (given === 0) {
    return null;
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="[&>span]:text-foreground text-muted-foreground leading-none">
        {t.rich({
          description:
            "On a conversation's page: how many of the people it was given to have practiced it. The first number is large.",
          message:
            "<big>{done, number}</big> of {given, plural, one {# person} other {# people}} tried it",
          values: { big, done, given },
        })}
      </h2>
      {people.length > 0 ? (
        <FaceWall>
          {people.map((person) => (
            <FaceWallPerson
              key={person.id}
              label={getFirstName(person.name)}
              open={{ href: getPersonPath(company, person.id) }}
              person={toFacePerson(person)}
              state={person.isDone ? "done" : undefined}
            />
          ))}
        </FaceWall>
      ) : (
        <PeopleMeter done={done} total={given} />
      )}
    </section>
  );
}
