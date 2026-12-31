import { getClassMark } from "@zoonk/core/schools/classes/class-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";
import { CountMark } from "./count-mark";

/**
 * `now` is the class that's on, `done` is over with its attendance taken, `accounted` is a class where nobody is
 * unexplained and `untaken` owes its attendance. Among others, `picked` are those chosen and `chosen` the one a page is
 * about.
 */
export type CircleState = "accounted" | "chosen" | "done" | "now" | "picked" | "plain" | "untaken";

const WASH_CLASS = "bg-[color-mix(in_oklab,var(--success)_15%,var(--background))]";

const STATE_CLASS = {
  accounted: WASH_CLASS,
  chosen: "bg-background border-foreground border-2",
  done: WASH_CLASS,
  now: "bg-background border-success shadow-[0_0_0_0.4375rem_color-mix(in_oklab,var(--success)_20%,transparent)] border-[max(2px,5cqw)]",
  picked: "bg-selected text-selected-foreground picked:forced-fill",
  plain: "bg-muted",
  untaken: "bg-background border-muted-foreground border-[max(1.5px,3cqw)] border-dashed",
} as const satisfies Readonly<Record<CircleState, string>>;

/** Read from a meter away, so the letters are as large as their number lets them be. */
function getLetters(mark: string): string {
  const { length } = mark;

  if (length <= 2) {
    return "text-[34cqw]";
  }

  return length === 3 ? "text-[29cqw]" : "text-[23cqw]";
}

function useStateWords(): Partial<Record<CircleState, string>> {
  const t = useExtracted();

  return {
    accounted: t({
      description:
        "Said by a screen reader after a class's name: attendance was taken, and nobody is away without a reason.",
      message: "everyone accounted for",
    }),
    done: t({
      description: "Said by a screen reader after a class's name.",
      message: "attendance taken",
    }),
    now: t({
      description: "Said by a screen reader after a class's name: the class is on.",
      message: "now",
    }),
    untaken: t({
      description: "Said by a screen reader after a class's name.",
      message: "attendance not taken",
    }),
  };
}

function CheckBadge() {
  return (
    <span className="bg-success text-background ring-background absolute inset-e-[-4%] bottom-[-4%] grid size-[34%] min-h-4 min-w-4 place-items-center rounded-full ring-2 forced-color-adjust-none">
      <CheckIcon className="size-[62%]" strokeWidth={3} />
    </span>
  );
}

/** Who: a class by its short name, or one of its subjects by its picture. */
export function ClassCircle({
  children,
  className,
  crest,
  isNamed = false,
  name,
  needed = 0,
  size,
  state = "plain",
}: {
  /** In place of the name, such as a subject's picture. */
  children?: React.ReactNode;
  className?: string;
  /** For whoever works at more than one school. */
  crest?: React.ComponentProps<typeof SchoolCrest>["school"] | null;
  /** The whole name is written beside it, so a screen reader hears only its marks here. */
  isNamed?: boolean;
  name: string;
  /** How many children nobody explained. */
  needed?: number;
  /** Pixels, or a CSS length such as one that follows its room. Left out, its class says it. */
  size?: number | string;
  state?: CircleState;
}) {
  const t = useExtracted();
  const stateWords = useStateWords();
  const mark = getClassMark(name);
  const words = [!isNamed && name, stateWords[state]].filter(Boolean).join(", ");

  return (
    <span
      className={cn("relative block size-13 shrink-0", className)}
      data-slot="class-circle"
      data-state={state}
      style={size === undefined ? undefined : { height: size, width: size }}
    >
      <span aria-hidden="true" className="@container-size absolute inset-0 select-none">
        <span
          className={cn(
            "absolute inset-0 grid place-items-center rounded-full font-semibold tracking-tight",
            STATE_CLASS[state],
          )}
          data-slot="class-circle-face"
        >
          {children ? (
            <span className="grid size-[58cqw] place-items-center *:size-full">{children}</span>
          ) : (
            <span className={cn("leading-none whitespace-nowrap", getLetters(mark))}>{mark}</span>
          )}
        </span>
        {state === "done" && <CheckBadge />}
        {crest && (
          <SchoolCrest
            className="ring-background absolute inset-s-[-6%] bottom-[-6%] size-[36%] min-h-4 min-w-4 ring-2"
            school={crest}
          />
        )}
      </span>
      {words && <span className="sr-only">{words}</span>}
      {crest && <span className="sr-only">{`, ${crest.name}`}</span>}
      {needed > 0 && (
        <CountMark
          className="ring-background absolute -inset-e-1 -top-1 ring-2"
          count={needed}
          label={t({
            description:
              "Said by a screen reader after a class's name: children who are away and whom nobody explained.",
            message:
              "{count, plural, one {, # child away with no reason} other {, # children away with no reason}}",
            values: { count: needed },
          })}
          tone="needed"
        />
      )}
    </span>
  );
}
