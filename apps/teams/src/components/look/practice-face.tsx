import { type FaceState, PersonFace } from "@zoonk/learn/_components/person-face";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { FaceDrawing } from "./face/face-drawing";
import { type FaceLook } from "./face/face-look";
import { type FaceMood } from "./face/face-mood";
import { type DrawnPerson, pickLook } from "./face/pick-look";

/** Who a practice is with. Their look comes from what the practice says of them, unless one is given. */
export function PracticeFace({
  className,
  isNamed = true,
  isTalking,
  look,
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
  look?: FaceLook;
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
      <FaceDrawing isTalking={isTalking} look={look ?? pickLook(person)} mood={mood} />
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
  style,
}: {
  children: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <p
      className={cn(
        "bg-background relative max-w-md rounded-2xl px-5 py-3.5 text-center text-lg leading-6 font-medium text-balance wrap-anywhere",
        className,
      )}
      data-slot="practice-bubble"
      style={style}
    >
      <Said words={children} />
      <BubbleTail />
    </p>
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
