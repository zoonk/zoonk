import { useGivenTitle } from "@/components/given/given-title";
import { PracticeFace } from "@/components/look/practice-face";
import { CourseCover } from "@zoonk/learn/_components/course-cover";
import { type Ground } from "@zoonk/learn/_components/ground";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { ShieldCheckIcon } from "lucide-react";
import { type Work } from "./their-work";

/** For what has no picture of its own. */
const STICKER: Partial<Record<Work["kind"], StickerName>> = {
  language: "globe",
  meeting: "speech bubble",
  news: "megaphone",
  situation: "speech bubble",
  task: "sticky note",
};

type Drawn = Pick<Work, "isRequired" | "kind" | "language" | "person" | "picture" | "title">;

function getWorkGround({ isRequired, kind }: Drawn, color: string | null): Ground {
  if (kind === "situation" || kind === "meeting") {
    return "conversation";
  }

  return isRequired ? "neutral" : { company: color };
}

/** Whom a practice is with, in a picture's place on its cover. */
export function CoverFace({ person }: { person: NonNullable<Work["person"]> }) {
  return (
    <span className="absolute inset-y-[14%] aspect-square">
      <PracticeFace person={person} size="100%" />
    </span>
  );
}

/** Something people were given, whatever it is, on a `CourseShelf`. */
export function WorkCover({
  children,
  color,
  open,
  work,
}: {
  children: React.ReactNode;
  color: string | null;
  open?: React.ComponentProps<typeof CourseCover>["open"];
  work: Drawn;
}) {
  const titleOf = useGivenTitle();
  const sticker = STICKER[work.kind];

  return (
    <CourseCover
      art={work.person && <CoverFace person={work.person} />}
      ground={getWorkGround(work, color)}
      mark={work.isRequired && <ShieldCheckIcon aria-hidden="true" className="size-4" />}
      open={open}
      picture={work.picture ?? (sticker ? getSticker(sticker) : null)}
      title={titleOf(work)}
    >
      {children}
    </CourseCover>
  );
}
