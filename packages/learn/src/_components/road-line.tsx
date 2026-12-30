import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { type RoadPlaces } from "./road-places";

/** Where the flag stands when the plan runs on past what fits. */
export const FLAG_AT_END = "(100cqw - var(--road-gutter) - 0.6875em)";

export function getPosition(offset: number): string {
  return `calc(var(--road-center) + ${offset} * var(--road-step))`;
}

/** Where the plan ends: a place of its own, or right beside the buddy that arrived. */
export function getFlagPosition({ buddy, flag }: Pick<RoadPlaces, "buddy" | "flag">): string {
  if (flag === null) {
    return `calc${FLAG_AT_END}`;
  }

  const place = getPosition(flag);
  const own = buddy?.on === "flag" ? `(${place} + var(--road-beside))` : place;
  return `min(${own}, ${FLAG_AT_END})`;
}

/** As the buddy hops to it, the flag comes from a place away. */
export const FLAG_FROM = "calc(var(--road-step) - var(--road-beside))";

/** The line stops short of the flag, and reaches it behind the buddy that arrived. */
const LINE_GAP = { ahead: "1.25em", arrived: "0.625em" } as const;

type LineLook = { className: string; from: string; key: string; width: string };

/**
 * One color of the line, shown through a window that ends where the color does. As the buddy hops to
 * the flag the window's end moves too, and the line in it moves back as much.
 */
function LineColor({
  arrives,
  line: { className, from, width },
  moves,
  start,
}: {
  arrives: boolean;
  line: LineLook;
  moves: boolean;
  start: string;
}) {
  const moved = arrives ? from : "0px";
  const style: CSSPropertiesWithVariables = { "--travel-x": moved, width };

  const lineStyle: CSSPropertiesWithVariables = {
    "--travel-x": `calc(var(--road-step) - ${moved})`,
    insetInlineStart: start,
    width: "200cqw",
  };

  return (
    <span
      className={cn(
        "absolute inset-y-0 inset-s-0 my-auto h-[0.1875em] overflow-hidden forced-color-adjust-none",
        arrives && "animate-travel",
      )}
      style={style}
    >
      <span
        className={cn("absolute inset-y-0", className, moves && "animate-travel")}
        style={lineStyle}
      />
    </span>
  );
}

export function RoadLine({ arrives, places }: { arrives: boolean; places: RoadPlaces }) {
  const { buddy, reached, starts } = places;
  const first = places.places[0]?.offset ?? 0;
  const isAtFlag = buddy?.on === "flag";
  const gap = isAtFlag ? LINE_GAP.arrived : LINE_GAP.ahead;
  const end = `calc(${getFlagPosition(places)} - ${gap})`;
  const blue = reached === Infinity ? end : `min(${getPosition(reached ?? 0)}, ${end})`;

  const lines: LineLook[] = [
    { className: "bg-surface-3", from: FLAG_FROM, key: "ahead", width: end },
    {
      className: "bg-success",
      from: `calc(${gap} - var(--road-beside))`,
      key: "behind",
      width: blue,
    },
  ];

  return (
    <span
      aria-hidden="true"
      className="absolute inset-x-0 bottom-0 h-[4em]"
      style={{ maskImage: "linear-gradient(to right, transparent, #000 2.5em)" }}
    >
      {lines
        .filter(({ key }) => key === "ahead" || reached !== null)
        .map((line) => (
          <LineColor
            arrives={arrives && isAtFlag}
            key={line.key}
            line={line}
            moves={arrives}
            start={starts ? `max(0px, ${getPosition(first)})` : "calc(-1 * var(--road-step))"}
          />
        ))}
    </span>
  );
}
