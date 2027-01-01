import { type FacePerson, FaceStack } from "@zoonk/learn/_components/person-face";

/** By how many there are. Together they're wider than another card's picture, so each can be read. */
const SIZES = ["88cqw", "68cqw", "54cqw"] as const;

/** The first few of these people in a card's picture, and never a row's. Who or how many they are is beside it. */
export function PeopleStack({ people }: { people: readonly FacePerson[] }) {
  const shown = people.slice(0, SIZES.length);

  return (
    <span className="flex w-full justify-center">
      <FaceStack isNamed people={shown} size={SIZES[shown.length - 1]} />
    </span>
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
