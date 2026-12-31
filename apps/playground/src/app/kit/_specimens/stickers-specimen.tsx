import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { STICKER_NAMES, getSticker } from "@zoonk/learn/stickers/stickers";

const SIZE = 96;

export function StickersSpecimen() {
  return (
    <ul className="grid grid-cols-3 gap-6 p-6 sm:grid-cols-6 lg:grid-cols-10">
      {STICKER_NAMES.map((name) => (
        <li className="flex flex-col items-center gap-2 text-center text-xs" key={name}>
          <LessonPicture className="h-auto w-full" picture={getSticker(name)} size={SIZE} />
          {name}
        </li>
      ))}
    </ul>
  );
}
