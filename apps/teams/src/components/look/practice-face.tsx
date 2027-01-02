import { type DrawnPerson } from "@zoonk/core/teams/pictures/drawn-person";
import { type FaceState, PersonFace } from "@zoonk/learn/_components/person-face";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { FaceDrawing } from "./face/face-drawing";
import { type FaceMood } from "./face/face-mood";
import { pickLook } from "./face/pick-look";

/** Who a practice is with, the same face wherever they show. */
export function PracticeFace({
  className,
  isNamed = true,
  isTalking,
  mood,
  person,
  size,
  state,
}: {
  className?: string;
  /** False where no name is beside the face, so a screen reader hears it here. */
  isNamed?: boolean;
  /** Their mouth is open while they speak. */
  isTalking?: boolean;
  mood?: FaceMood;
  person: DrawnPerson;
  size?: number | string;
  state?: FaceState;
}) {
  return (
    <PersonFace
      className={className}
      isNamed={isNamed}
      person={{ id: person.name, name: person.name }}
      size={size}
      state={state}
    >
      <FaceDrawing isTalking={isTalking} look={pickLook(person)} mood={mood} />
    </PersonFace>
  );
}

/** Somebody's words, in the quotation marks of the reader's language. */
export function Said({ words }: { words: string }) {
  const t = useExtracted();

  return t({
    description:
      "Somebody's own words in quotation marks. {words} is a sentence such as “It’s too expensive.”",
    message: "“{words}”",
    values: { words },
  });
}

/** What they say first, over their face (`PracticeFace` right under it). */
export function PracticeBubble({
  children,
  className,
  onClick,
  style,
}: {
  children: string;
  className?: string;
  /** For whoever may change what they say. */
  onClick?: () => void;
  style?: React.CSSProperties;
}) {
  const look = {
    className: cn(
      "bg-background relative max-w-md rounded-2xl px-5 py-3.5 text-center text-lg leading-6 font-medium text-balance wrap-anywhere",
      onClick &&
        "hover:ring-border focus-visible:ring-ring/50 press outline-none hover:ring-1 focus-visible:ring-[3px]",
      className,
    ),
    "data-slot": "practice-bubble",
    style,
  };

  const words = (
    <>
      <Said words={children} />
      <BubbleTail />
    </>
  );

  return onClick ? (
    <button {...look} onClick={onClick} type="button">
      {words}
    </button>
  ) : (
    <p {...look}>{words}</p>
  );
}

export function BubbleTail({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-background absolute -bottom-1.5 left-1/2 size-3.5 -translate-x-1/2 rotate-45 rounded-xs",
        className,
      )}
    />
  );
}
