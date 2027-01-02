import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { initialsOf } from "@zoonk/ui/lib/person-initials";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { getFaceGround } from "./face-ground";

export type FacePerson = {
  /** What keeps their color the same everywhere. */
  id: number | string;
  /** Their photo. */
  image?: string | null;
  name: string;
};

/** Left out, nothing is said of them; nobody is ever marked as not having started. */
export type FaceState = "done" | "underWay";

/** Pixels, or a CSS length, such as one that follows the room it's in. */
export type FaceSize = number | string;

const PERCENT = 100;
const FACE_SIZE = 40;
const STACK_SIZE = 28;
const MOST_STACKED = 4;

/** The ring grows with the face, between what a 24px one can show and what a large one can carry. */
const RING: CSSPropertiesWithVariables = {
  "--ring-gap": "clamp(1.5px, 5cqw, 3.5px)",
  "--ring-line": "clamp(2px, 6cqw, 5px)",
};

function Ring({ share }: { share: number }) {
  return (
    <span
      className="absolute rounded-full forced-color-adjust-none"
      data-slot="face-ring"
      style={{
        background: `conic-gradient(var(--success) ${Math.min(1, Math.max(0, share)) * PERCENT}%, var(--surface-3) 0)`,
        inset: "calc((var(--ring-gap) + var(--ring-line)) * -1)",
        mask: "radial-gradient(farthest-side, transparent calc(100% - var(--ring-line) - 0.5px), #000 calc(100% - var(--ring-line)))",
      }}
    />
  );
}

// Sizes only a face has are styles and no classes: an app that shows no face would load them too.
const BADGE: React.CSSProperties = {
  bottom: "-8%",
  height: "clamp(0.6875rem, 38cqw, 2.25rem)",
  insetInlineEnd: "-8%",
  width: "clamp(0.6875rem, 38cqw, 2.25rem)",
};

const DOT: React.CSSProperties = {
  height: "clamp(0.5rem, 20cqw, 1rem)",
  insetInlineEnd: 0,
  width: "clamp(0.5rem, 20cqw, 1rem)",
};

function CheckBadge({ className }: { className: string }) {
  return (
    <span
      className={cn(
        "ring-background absolute grid place-items-center rounded-full ring-2 forced-color-adjust-none",
        className,
      )}
      data-slot="face-check"
      style={BADGE}
    >
      <CheckIcon strokeWidth={3} style={{ height: "62%", width: "62%" }} />
    </span>
  );
}

function Portrait({
  children,
  isPicked,
  person,
}: {
  children?: React.ReactNode;
  isPicked: boolean;
  person: FacePerson;
}) {
  const isInk = isPicked && !children && !person.image;

  return (
    <span
      className={cn(
        "absolute inset-0 grid place-items-center overflow-hidden rounded-full",
        isInk && "bg-selected text-selected-foreground",
      )}
      style={isInk ? undefined : { backgroundColor: getFaceGround(person.id) }}
    >
      {children ?? (
        <span className="leading-none font-medium" style={{ fontSize: "34cqw" }}>
          {initialsOf(person.name)}
        </span>
      )}
      {!children && person.image && (
        // oxlint-disable-next-line next/no-img-element -- The packages have no image service; a photo is stored small.
        <img
          alt=""
          className="absolute inset-0 size-full object-cover"
          decoding="async"
          draggable={false}
          src={person.image}
        />
      )}
    </span>
  );
}

function Dot({ tone }: { tone: "needed" | "new" }) {
  return (
    <span
      className={cn(
        "ring-background absolute top-0 rounded-full ring-2 forced-color-adjust-none",
        tone === "needed" ? "bg-warning" : "bg-foreground",
      )}
      style={DOT}
    />
  );
}

/** How much of the ring there is to draw. Undefined where a check or nothing stands in its place. */
function findRing({
  isDone,
  keepsRing,
  share,
  state,
}: {
  isDone: boolean;
  keepsRing: boolean;
  share: number | undefined;
  state: FaceState | undefined;
}): number | undefined {
  if (isDone && !keepsRing) {
    return undefined;
  }

  return share ?? (state === "underWay" ? 1 : undefined);
}

function useFaceWords() {
  const t = useExtracted();
  const format = useFormatter();

  return ({ isDone, share, state }: { isDone: boolean; share?: number; state?: FaceState }) => {
    if (isDone) {
      return t(", done");
    }

    if (share !== undefined) {
      return `, ${format.number(share, { maximumFractionDigits: 0, style: "percent" })}`;
    }

    return state === "underWay"
      ? t({
          description:
            "Read aloud right after a person's name: they've started a course and haven't finished it.",
          message: ", under way",
        })
      : "";
  };
}

/**
 * A person: their photo, or their initials on a soft ground that's always theirs. A check is done and
 * a blue ring is under way, or how far they are when a `share` is given. The ring stands outside the
 * face's own size, so faces with and without one line up.
 */
export function PersonFace({
  children,
  className,
  dot,
  dotTone = "new",
  isNamed = false,
  isPicked = false,
  keepsRing = false,
  person,
  share,
  size = FACE_SIZE,
  state,
}: {
  /** Drawn in place of the photo, such as a made-up person's face. */
  children?: React.ReactNode;
  className?: string;
  /** What a dot at the top says to a screen reader, such as that they wrote. */
  dot?: string;
  /** Black is something new from them, and amber somebody who needs whoever is looking. */
  dotTone?: "needed" | "new";
  /** Their name is written beside the face, so a screen reader hears only their state here. */
  isNamed?: boolean;
  /** Chosen among others. */
  isPicked?: boolean;
  /** A whole ring when it's full, where a check would say there's nothing left to do for them. */
  keepsRing?: boolean;
  person: FacePerson;
  /** From 0 to 1, drawn as the ring. */
  share?: number;
  size?: FaceSize;
  state?: FaceState;
}) {
  const faceWords = useFaceWords();
  const isDone = state === "done" || (share !== undefined && share >= 1);
  const ring = findRing({ isDone, keepsRing, share, state });
  const isChecked = isDone && !keepsRing && !isPicked;
  const words = `${isNamed ? "" : person.name}${faceWords({ isDone, share, state })}${dot ? `, ${dot}` : ""}`;

  return (
    <span
      className={cn("relative block shrink-0", className)}
      data-slot="person-face"
      data-state={isDone ? "done" : state}
      style={{ height: size, width: size }}
    >
      <span
        aria-hidden="true"
        className="text-foreground @container-size absolute inset-0 select-none"
      >
        <span className="absolute inset-0" style={RING}>
          {ring !== undefined && <Ring share={ring} />}
          <Portrait isPicked={isPicked} person={person}>
            {children}
          </Portrait>
          {isPicked && <CheckBadge className="bg-selected text-selected-foreground" />}
          {isChecked && <CheckBadge className="bg-success text-background" />}
          {dot && <Dot tone={dotTone} />}
        </span>
      </span>
      {words && <span className="sr-only">{words}</span>}
    </span>
  );
}

/** Any more and a face covers the last letter of the one before it. */
const OVERLAP = 0.2;

function toLength(size: FaceSize): string {
  return typeof size === "number" ? `${size}px` : size;
}

/** A few faces overlapped, then how many more: a team, or who something is for. */
export function FaceStack({
  className,
  count,
  isNamed = false,
  most = MOST_STACKED,
  people,
  size = STACK_SIZE,
}: {
  className?: string;
  /** Everybody, when `people` holds only the first ones. */
  count?: number;
  /** Who they are is written beside them, so a screen reader skips the faces. */
  isNamed?: boolean;
  most?: number;
  people: readonly FacePerson[];
  size?: FaceSize;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const shown = people.slice(0, most);
  const more = (count ?? people.length) - shown.length;
  const overlap = { marginInlineStart: `calc(${toLength(size)} * ${-OVERLAP})` };
  const names = shown.map((person) => person.name);

  const others = t({
    description:
      "Read aloud after a few people's names, as the last item of the list: how many more there are.",
    message: "{count, plural, one {# more} other {# more}}",
    values: { count: more },
  });

  if (shown.length === 0) {
    return null;
  }

  return (
    <span className={cn("flex", className)} data-slot="face-stack">
      <span aria-hidden="true" className="flex">
        {shown.map((person, index) => (
          <span
            className="ring-background relative block rounded-full ring-2"
            key={person.id}
            style={index > 0 ? overlap : undefined}
          >
            <PersonFace person={person} size={size} />
          </span>
        ))}
        {more > 0 && (
          <span
            className="ring-background bg-muted text-muted-foreground @container-size relative grid shrink-0 place-items-center rounded-full ring-2"
            style={{ ...overlap, height: size, width: size }}
          >
            <span className="leading-none font-medium tabular-nums" style={{ fontSize: "30cqw" }}>
              {format.number(more, { notation: "compact", signDisplay: "always" })}
            </span>
          </span>
        )}
      </span>
      {!isNamed && (
        <span className="sr-only">{format.list(more > 0 ? [...names, others] : names)}</span>
      )}
    </span>
  );
}
