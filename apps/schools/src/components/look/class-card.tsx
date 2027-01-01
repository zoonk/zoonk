import { getClassMark } from "@zoonk/core/schools/classes/class-mark";
import { PictureCard } from "@zoonk/learn/_components/picture-card";
import { cn } from "@zoonk/ui/lib/utils";
import { type CircleState, ClassCircle } from "./class-circle";

/** The room a class's circle leaves for the ring of the one that's on. */
const CIRCLE_SIZE = "86cqw";

/** Whether a class's circle has less than its whole name. */
export function isNameCut(name: string): boolean {
  return getClassMark(name) !== name.replaceAll(/\s+/gu, "");
}

/** One class. A name that's whole in its circle isn't said again under it, where what it's about goes instead. */
export function ClassCard({
  about,
  children,
  crest,
  isDone = false,
  name,
  state = "plain",
  ...card
}: Pick<React.ComponentProps<typeof PictureCard>, "children" | "chevron" | "open"> & {
  about?: string;
  /** For whoever works at more than one school. */
  crest?: React.ComponentProps<typeof ClassCircle>["crest"];
  /** Something about it is done, which its corner says. */
  isDone?: boolean;
  name: string;
  state?: CircleState;
}) {
  const isCut = isNameCut(name);
  const isAlone = !isCut && !about && !children;

  return (
    <PictureCard
      art={
        <ClassCircle
          className={cn(
            state === "plain" && "**:data-[slot=class-circle-face]:bg-background",
            // With nothing under it, it's in the middle of the card.
            isAlone && "translate-y-2",
          )}
          crest={crest}
          isNamed={isCut}
          name={name}
          size={CIRCLE_SIZE}
          state={state}
        />
      }
      state={isDone ? "done" : "ready"}
      title={isCut ? name : about}
      {...card}
    >
      {children}
    </PictureCard>
  );
}
