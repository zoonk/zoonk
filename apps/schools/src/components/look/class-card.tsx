import { getClassMark } from "@zoonk/core/schools/classes/class-mark";
import { PictureCard } from "@zoonk/learn/_components/picture-card";
import { ClassCircle } from "./class-circle";

/** The room a class's circle leaves for the ring of the one that's on. */
const CIRCLE_SIZE = "86cqw";

/** Whether a class's circle has less than its whole name. */
export function isNameCut(name: string): boolean {
  return getClassMark(name) !== name.replaceAll(/\s+/gu, "");
}

/** One class. A name that's whole in its circle isn't said again under it, where what it's about goes instead. */
export function ClassCard({
  about,
  circle,
  name,
  ...card
}: Pick<React.ComponentProps<typeof PictureCard>, "children" | "chevron" | "open" | "state"> & {
  about?: string;
  circle?: Omit<React.ComponentProps<typeof ClassCircle>, "isNamed" | "name" | "size">;
  name: string;
}) {
  const isCut = isNameCut(name);

  return (
    <PictureCard
      art={<ClassCircle isNamed={isCut} name={name} size={CIRCLE_SIZE} {...circle} />}
      title={isCut ? name : about}
      {...card}
    />
  );
}
