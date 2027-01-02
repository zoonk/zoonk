import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";

const STICKER_SIZE = 32;

/** What a card of the script is, by the same mark wherever it's read: where it's written, and by whoever plays them. */
export function ScriptHead({
  children,
  sticker,
  title,
}: {
  /** At the end of its line. */
  children?: React.ReactNode;
  sticker: StickerName;
  title: string;
}) {
  return (
    <span className="flex items-center gap-2.5 text-sm font-semibold">
      <LessonPicture
        className="size-8 shrink-0"
        picture={getSticker(sticker)}
        size={STICKER_SIZE}
      />
      {title}
      {children}
    </span>
  );
}
