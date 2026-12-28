import { type InterestKind, type PublicPerson } from "@/lib/person";
import {
  BookIcon,
  HeadphonesIcon,
  PartyPopperIcon,
  PuzzleIcon,
  TvIcon,
  WrenchIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { Row, RowWords, Rows } from "./rows";

const ICONS = {
  do: PartyPopperIcon,
  listen: HeadphonesIcon,
  // Someone plays an instrument, a sport or a board game as often as a video game.
  play: PuzzleIcon,
  read: BookIcon,
  use: WrenchIcon,
  watch: TvIcon,
} satisfies Record<InterestKind, typeof BookIcon>;

const CHIP_CLASS =
  "border-input text-muted-foreground hover:text-foreground has-checked:bg-muted has-checked:text-foreground has-focus-visible:ring-ring/50 hit-area relative flex h-9 shrink-0 cursor-pointer items-center rounded-lg border px-2.5 text-sm font-medium has-checked:border-transparent has-focus-visible:ring-[3px]";

const ALL = "all";

function useKindNames(): Record<InterestKind, string> {
  const t = useExtracted("interestKinds");

  return {
    do: t({
      description: "[do-interest] A kind of interest: things somebody does.",
      message: "Do",
    }),
    listen: t({
      description: "[listen-interest] A kind of interest: music and podcasts.",
      message: "Listen",
    }),
    play: t({
      description: "[play-interest] A kind of interest: games, sports and instruments.",
      message: "Play",
    }),
    read: t({ description: "[read-interest] A kind of interest: books.", message: "Read" }),
    use: t({
      description: "[use-interest] A kind of interest: tools and products somebody uses.",
      message: "Use",
    }),
    watch: t({
      description: "[watch-interest] A kind of interest: films and shows.",
      message: "Watch",
    }),
  };
}

function Kind({ children, value }: { children: React.ReactNode; value: InterestKind | "all" }) {
  return (
    <label className={CHIP_CLASS}>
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

/** Picking a kind needs no script: `people.css` hides the other kinds' rows. */
export function Interests({ person }: { person: PublicPerson }) {
  const t = useExtracted();
  const names = useKindNames();
  const kinds = [...new Set(person.interests.map(({ kind }) => kind))];

  return (
    <div className="interests flex flex-col gap-5">
      {kinds.length > 1 && (
        <fieldset className="min-w-0">
          <legend className="sr-only">
            {t({
              description:
                "A tab on somebody's page: what they like to read, watch, listen to and do.",
              message: "Interests",
            })}
          </legend>
          {/* A fieldset grows with what it holds, so what scrolls is inside it. */}
          <div className="-mx-4 -my-1 flex scrollbar-none gap-2 overflow-x-auto px-4 py-1">
            <Kind value={ALL}>
              {t({
                description: "[catalog-filter] A filter's first choice: interests of every kind.",
                message: "All",
              })}
            </Kind>
            {kinds.map((kind) => (
              <Kind key={kind} value={kind}>
                {names[kind]}
              </Kind>
            ))}
          </div>
        </fieldset>
      )}
      {/* Every row has its hairline and the list clips the first, so hiding rows moves none. */}
      <div className="max-w-form overflow-y-clip">
        <Rows className="-mt-px *:border-t">
          {person.interests.map(({ id, kind, line, title }) => {
            const Icon = ICONS[kind];

            return (
              <Row data-kind={kind} key={id}>
                <Icon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
                <RowWords title={title} />
                {line && (
                  <span className="text-muted-foreground max-w-1/2 text-right text-xs">{line}</span>
                )}
              </Row>
            );
          })}
        </Rows>
      </div>
    </div>
  );
}
