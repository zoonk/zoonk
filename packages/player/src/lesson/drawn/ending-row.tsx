import { ANSWER_TONE } from "@zoonk/learn/_components/answer-tone";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Kbd } from "@zoonk/ui/components/kbd";
import { pickKey, shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { XIcon } from "lucide-react";
import { NotQuite } from "../../components/not-quite";

/** `long`: a picture as wide as the row, with its name over it. */
export type EndingLayout = "beside" | "long" | "words";

const ROW_CLASS: Record<EndingLayout, string> = {
  beside: "flex-wrap gap-x-3 gap-y-2 sm:flex-col sm:flex-nowrap",
  long: "flex-col gap-1 sm:flex-row sm:items-center sm:gap-4",
  words: "min-h-13 flex-col justify-center px-4",
};

const NAME_LINE_CLASS = "min-h-8 items-center [@media(height<41rem)]:min-h-7";

const NAME_CLASS: Record<EndingLayout, string> = {
  beside:
    "min-w-auto max-w-full flex-1 grow-999 flex-col justify-between pt-1.5 sm:min-h-10 sm:min-w-0 sm:w-full sm:flex-none sm:flex-row sm:items-center sm:justify-start sm:pt-0",
  long: cn(NAME_LINE_CLASS, "sm:flex-1"),
  words: NAME_LINE_CLASS,
};

/** Beside a name the picture's width never grows with the text, and it goes under one too long for the row. */
const PICTURE_CLASS = {
  beside: "w-[min(190px,58%)] grow sm:w-full",
  long: "flex-1 sm:w-80 sm:flex-none",
};

function getTone({ isRight, isTried }: { isRight: boolean; isTried: boolean }) {
  if (isTried) {
    return ANSWER_TONE.wrong;
  }

  return isRight ? ANSWER_TONE.right : ANSWER_TONE.idle;
}

function MissMark({ className }: { className?: string }) {
  return (
    <XIcon aria-hidden="true" className={cn("text-destructive-text size-4 shrink-0", className)} />
  );
}

export function EndingRow({
  children,
  dips,
  index,
  isOpen,
  isRight,
  isTried,
  label,
  landed,
  layout,
  onTap,
  pictureClass,
  why,
}: {
  /** Its picture, left out when the pictures don't tell the endings apart. */
  children?: React.ReactNode;
  dips: boolean;
  index: number;
  isOpen: boolean;
  isRight: boolean;
  isTried: boolean;
  label: string;
  landed?: React.ReactNode;
  layout: EndingLayout;
  onTap: () => void;
  pictureClass?: string;
  /** Why the tap just made was wrong, said where it was made. */
  why?: string;
}) {
  const canPress = isOpen && !isTried;

  return (
    <button
      aria-disabled={!canPress || undefined}
      aria-keyshortcuts={isOpen ? shortcutKeys("pick", index) : undefined}
      className={cn(
        "bg-background press focus-visible:outline-ring/50 flex w-full min-w-0 rounded-xl p-3 text-start transition-colors outline-none [--press-scale:0.99] focus-visible:outline-3 focus-visible:outline-solid [@media(height<41rem)]:py-2",
        getTone({ isRight, isTried }),
        why && layout !== "words" ? "flex-col gap-0.5" : ROW_CLASS[layout],
        dips && why && "animate-dip",
      )}
      data-slot="drawn-ending"
      onClick={onTap}
      type="button"
    >
      <span
        className={cn(
          "flex min-w-0 gap-2",
          why
            ? cn(NAME_LINE_CLASS, "w-full", layout === "beside" && "sm:min-h-10")
            : NAME_CLASS[layout],
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="hidden shrink-0 place-items-center *:col-start-1 *:row-start-1 pointer-fine:grid">
            {why && <MissMark />}
            <Kbd aria-hidden="true" className={cn(!canPress && "invisible")}>
              {pickKey(index)}
            </Kbd>
          </span>
          <span className="min-w-0 text-base leading-tight font-semibold text-balance wrap-break-word">
            <LessonRichText text={label} />
          </span>
        </span>
        {landed}
        {why && <MissMark className="ms-auto pointer-fine:hidden" />}
      </span>

      {why && (
        <span
          aria-hidden="true"
          className={cn("text-sm leading-snug", layout !== "beside" && "pointer-fine:ps-7.5")}
        >
          <NotQuite reason={why} />
        </span>
      )}

      {children && !why && layout !== "words" && (
        <span
          className={cn(
            "relative self-stretch sm:flex-1",
            PICTURE_CLASS[layout],
            pictureClass,
            isTried && "opacity-40",
          )}
        >
          {children}
        </span>
      )}
    </button>
  );
}
