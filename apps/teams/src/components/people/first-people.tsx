import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useExtracted } from "next-intl";

const SHOWN = 5;

/** The first of a list of people, and the rest behind a press. */
export function FirstPeople<Person>({
  draw,
  people,
}: {
  draw: (people: readonly Person[]) => React.ReactNode;
  people: readonly Person[];
}) {
  const t = useExtracted();
  // One more takes the room of the line that would open it.
  const shown = people.length > SHOWN + 1 ? SHOWN : people.length;

  return (
    <>
      {draw(people.slice(0, shown))}
      {people.length > shown && (
        <QuietDisclosure
          label={t({
            description: "[more-people] Opens the rest of a list of people.",
            id: "morePeople",
            message: "{count, number} more",
            values: { count: people.length - shown },
          })}
        >
          {draw(people.slice(shown))}
        </QuietDisclosure>
      )}
    </>
  );
}
