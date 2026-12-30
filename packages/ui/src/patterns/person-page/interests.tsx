import { cn } from "@zoonk/ui/lib/utils";
import {
  BookIcon,
  HeadphonesIcon,
  type LucideIcon,
  PartyPopperIcon,
  PuzzleIcon,
  TvIcon,
  WrenchIcon,
} from "lucide-react";
import { PERSON_ROW_CLASS, PersonRowWords } from "./rows";

/** In the order they're listed. */
export const INTEREST_KINDS = ["read", "watch", "listen", "play", "do", "use"] as const;

export type InterestKind = (typeof INTEREST_KINDS)[number];

export const INTEREST_ICONS = {
  do: PartyPopperIcon,
  listen: HeadphonesIcon,
  // Someone plays an instrument, a sport or a board game as often as a video game.
  play: PuzzleIcon,
  read: BookIcon,
  use: WrenchIcon,
  watch: TvIcon,
} satisfies Record<InterestKind, LucideIcon>;

const ALL = "all";

/** Picking a kind hides the rows of the others with these rules alone, so it needs no script. */
const ONLY_PICKED_CLASS = cn(
  "has-[input[value=do]:checked]:[&_[data-kind]:not([data-kind=do])]:hidden",
  "has-[input[value=listen]:checked]:[&_[data-kind]:not([data-kind=listen])]:hidden",
  "has-[input[value=play]:checked]:[&_[data-kind]:not([data-kind=play])]:hidden",
  "has-[input[value=read]:checked]:[&_[data-kind]:not([data-kind=read])]:hidden",
  "has-[input[value=use]:checked]:[&_[data-kind]:not([data-kind=use])]:hidden",
  "has-[input[value=watch]:checked]:[&_[data-kind]:not([data-kind=watch])]:hidden",
);

const KIND_CLASS =
  "border-input text-muted-foreground hover:text-foreground has-checked:bg-muted has-checked:text-foreground has-focus-visible:ring-ring/50 contrast-more:has-checked:border-input hit-area relative flex h-9 shrink-0 cursor-pointer items-center rounded-lg border px-2.5 text-sm font-medium transition-colors has-checked:border-transparent has-focus-visible:ring-[3px]";

function Kind({ children, value }: { children: React.ReactNode; value: string }) {
  return (
    <label className={KIND_CLASS}>
      <input
        className="sr-only"
        defaultChecked={value === ALL}
        name="kind"
        type="radio"
        value={value}
      />
      {children}
    </label>
  );
}

type Interest = {
  id: string;
  kind: InterestKind;
  /** Who made it, or a link to it. */
  line?: React.ReactNode;
  title: string;
};

/** What someone likes, with the kinds there are to narrow it to. */
export function InterestList({
  interests,
  names,
}: {
  interests: readonly Interest[];
  names: Record<InterestKind, string> & { all: string; legend: string };
}) {
  const kinds = INTEREST_KINDS.filter((kind) => interests.some((item) => item.kind === kind));

  return (
    <div className={cn("flex flex-col gap-5", ONLY_PICKED_CLASS)}>
      {kinds.length > 1 && (
        <fieldset className="min-w-0">
          <legend className="sr-only">{names.legend}</legend>
          {/* A fieldset grows with what it holds, so what scrolls is inside it. */}
          <div className="scroll-fade-x -mx-4 -my-1 flex scrollbar-none gap-2 overflow-x-auto px-4 py-1">
            <Kind value={ALL}>{names.all}</Kind>
            {kinds.map((kind) => (
              <Kind key={kind} value={kind}>
                {names[kind]}
              </Kind>
            ))}
          </div>
        </fieldset>
      )}
      {/* Every row has its hairline and the list clips the first, so hiding rows moves none. */}
      <div className="max-w-form w-full overflow-y-clip">
        <ul className="-mt-px flex flex-col *:border-t">
          {interests.map(({ id, kind, line, title }) => {
            const Icon = INTEREST_ICONS[kind];

            return (
              <li className={PERSON_ROW_CLASS} data-kind={kind} key={id}>
                <Icon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
                <PersonRowWords title={title} />
                {line && (
                  <span className="text-muted-foreground max-w-1/2 text-right text-xs">{line}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
