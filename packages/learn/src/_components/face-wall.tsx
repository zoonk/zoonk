import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { LearnLink } from "../learn-link";
import { PersonFace } from "./person-face";

const SIZE = 52;
/** What each name has past its face, and the least that holds a first name: both in pixels. */
const ROOM = 24;
const LEAST = 76;
/** From one face to the next at the usual size, in pixels. */
export const FACE_STEP = LEAST;

/** People as faces with their names. The first face stands on the page's edge. */
export function FaceWall({
  className,
  size = SIZE,
  style,
  ...props
}: React.ComponentProps<"ul"> & {
  /** Each face's, in pixels. */
  size?: number;
}) {
  const width = Math.max(LEAST, size + ROOM);

  const wall: CSSPropertiesWithVariables = {
    "--wall-face": `${size}px`,
    gridTemplateColumns: `repeat(auto-fill, ${width}px)`,
    marginInline: (size - width) / 2,
  };

  return (
    <ul
      className={cn("grid gap-y-3", className)}
      data-slot="face-wall"
      style={{ ...wall, ...style }}
      {...props}
    />
  );
}

const ITEM_CLASS =
  "flex w-full flex-col items-center rounded-lg px-1 py-2 text-center text-xs leading-4";

const PRESSABLE_CLASS =
  "hover:bg-muted/70 active:bg-muted focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]";

/** One person of a `FaceWall`. Pressed among others (`isPicked`), they turn to the text color. */
export function FaceWallPerson({
  children,
  detail,
  label,
  open,
  ...face
}: Pick<
  React.ComponentProps<typeof PersonFace>,
  "children" | "dot" | "dotTone" | "isPicked" | "keepsRing" | "person" | "share" | "state"
> & {
  /** One small thing under the name, such as a day. */
  detail?: React.ReactNode;
  /** Shown in place of their whole name, such as the first one. */
  label?: string;
  open?: { href: string } | { onClick: () => void };
}) {
  const { person, state } = face;

  // The name comes first for a screen reader, which hears the state after it.
  const shown = (
    <>
      <span
        aria-hidden={label ? "true" : undefined}
        className={cn(
          "long-words order-1 mt-2 line-clamp-2 max-w-full font-medium wrap-anywhere",
          state === "done" && "text-muted-foreground",
        )}
      >
        {label ?? person.name}
      </span>
      <PersonFace isNamed={!label} size="var(--wall-face)" {...face}>
        {children}
      </PersonFace>
      {detail && (
        <span className="text-muted-foreground text-2xs order-2 -mx-1 font-mono tabular-nums">
          {detail}
        </span>
      )}
    </>
  );

  if (!open) {
    return <li className={ITEM_CLASS}>{shown}</li>;
  }

  return (
    <li className="flex">
      {"href" in open ? (
        <LearnLink className={cn(ITEM_CLASS, PRESSABLE_CLASS)} href={open.href}>
          {shown}
        </LearnLink>
      ) : (
        <button
          aria-pressed={face.isPicked}
          className={cn(ITEM_CLASS, PRESSABLE_CLASS)}
          onClick={open.onClick}
          type="button"
        >
          {shown}
        </button>
      )}
    </li>
  );
}

/** After the last face there's room for: how many more there are. */
export function FaceWallMore({
  count,
  label,
  onClick,
  ...props
}: Omit<React.ComponentProps<"li">, "onClick"> & {
  count: number;
  /** For a screen reader, which hears it in place of the number. */
  label: string;
  onClick: () => void;
}) {
  return (
    <li className="flex" {...props}>
      <button
        aria-label={label}
        className={cn(ITEM_CLASS, PRESSABLE_CLASS)}
        onClick={onClick}
        type="button"
      >
        <span className="bg-muted text-muted-foreground grid size-(--wall-face) place-items-center rounded-full text-sm font-medium tabular-nums">
          {`+${count}`}
        </span>
      </button>
    </li>
  );
}

/** After the last face: brings somebody in. */
export function FaceWallAdd({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <li className="flex">
      <button className={cn(ITEM_CLASS, PRESSABLE_CLASS)} onClick={onClick} type="button">
        <span
          aria-hidden="true"
          className="border-input text-muted-foreground grid size-(--wall-face) place-items-center rounded-full border border-dashed"
        >
          <PlusIcon style={{ height: "24%", width: "24%" }} />
        </span>
        <span className="sr-only">{label}</span>
      </button>
    </li>
  );
}
