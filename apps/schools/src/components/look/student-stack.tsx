import { type FacePerson, FaceStack } from "@zoonk/learn/_components/person-face";

/** What's wider than a card's picture, in the middle of it all the same. */
export function WideArt({ children }: { children: React.ReactNode }) {
  return <span className="flex w-[100cqw] min-w-0 justify-center gap-[6cqw]">{children}</span>;
}

/** By how many there are. Together they're wider than another card's picture, so each can be read. */
const SIZES = ["88cqw", "68cqw", "54cqw"] as const;

/** The first few of these people in a card's picture, and never a row's. Who or how many they are is beside it. */
export function PeopleStack({ people }: { people: readonly FacePerson[] }) {
  const shown = people.slice(0, SIZES.length);

  return (
    <WideArt>
      <FaceStack isNamed people={shown} size={SIZES[shown.length - 1]} />
    </WideArt>
  );
}

export function StudentStack({
  students,
}: {
  students: readonly { name: { full: string }; personId: string }[];
}) {
  return (
    <PeopleStack
      people={students.map(({ name, personId }) => ({ id: personId, name: name.full }))}
    />
  );
}
