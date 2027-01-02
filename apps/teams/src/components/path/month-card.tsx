import { BEFORE_DAY_ONE } from "@zoonk/core/teams/path/path-parts";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { useExtracted } from "next-intl";
import { type PathRow, isPicked, useRowTitle } from "./row-words";

const PICTURE_SIZE = 36;
const FACE_SIZE = 24;

const STICKERS = {
  do: "sticky note",
  learn: "open book",
  meet: "speech bubble",
  practice: "headphones",
  say: "flag",
} as const satisfies Record<PathRow["thing"]["kind"], StickerName>;

/** Before somebody's first day, meeting them is writing to them. */
function toSticker({ day, kind }: PathRow["thing"]): StickerName {
  return kind === "meet" && day === BEFORE_DAY_ONE ? "envelope" : STICKERS[kind];
}

/** Who does it, when that's their lead, their buddy or somebody named. */
function Who({ row: { thing, whoName } }: { row: PathRow }) {
  const t = useExtracted();
  const who = "who" in thing ? thing.who : null;

  if (!who) {
    return null;
  }

  if (who.kind === "person" && whoName) {
    return <PersonFace person={{ id: who.personId, name: whoName }} size={FACE_SIZE} />;
  }

  return (
    <span className="bg-muted text-muted-foreground text-2xs shrink-0 rounded-sm px-1.5 py-0.5 font-medium">
      {who.kind === "buddy"
        ? t({
            description:
              "On a card of a new person's first month: whoever helps them settle in does it.",
            message: "Buddy",
          })
        : t({
            description: "On a card of a new person's first month: whoever leads them does it.",
            message: "Lead",
          })}
    </span>
  );
}

/** One thing of a first month: a picture, its name, and whoever does it. Pressed, it can be changed. */
export function MonthCard({ onOpen, row }: { onOpen: () => void; row: PathRow }) {
  const titleOf = useRowTitle();
  const { picture, thing } = row;

  return (
    <button
      className="hover:bg-muted/40 focus-visible:ring-ring/50 flex min-h-15 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start text-sm font-medium outline-none focus-visible:ring-[3px]"
      onClick={onOpen}
      type="button"
    >
      <LessonPicture
        className="text-muted-foreground size-9 shrink-0"
        drawn={!isPicked(row)}
        picture={picture ?? getSticker(toSticker(thing))}
        size={PICTURE_SIZE}
      />
      <span className="long-words min-w-0 flex-1 wrap-anywhere">{titleOf(row)}</span>
      <Who row={row} />
    </button>
  );
}
