import { FaceStack } from "@zoonk/learn/_components/person-face";

/** The first few of these students in a card's picture. Who or how many they are is written beside it. */
export function StudentStack({
  most = 3,
  size = "44cqw",
  students,
}: {
  most?: number;
  size?: `${number}cqw`;
  students: readonly { name: { full: string }; personId: string }[];
}) {
  const people = students
    .slice(0, most)
    .map(({ name, personId }) => ({ id: personId, name: name.full }));

  return <FaceStack isNamed most={most} people={people} size={size} />;
}
