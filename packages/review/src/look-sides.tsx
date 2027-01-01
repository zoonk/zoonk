import { LookChange, type LookItem } from "./look-change";
import { type ReviewWords } from "./review-words";

type Look = NonNullable<LookItem["after"]>;

/** A look as it will be over how it is, with what a screen reader says of each. */
export function LookSides({
  isDecided,
  item,
  words: { look: words },
}: {
  isDecided: boolean;
  item: LookItem;
  words: ReviewWords;
}) {
  const nameFace = ({ fontId, kind }: Look["text"]) =>
    item.fonts.find(({ id }) => id === fontId)?.name ?? words.faces[kind];

  const say = (look: Look | null) =>
    look
      ? words.said({
          ...look.colors,
          titleFace: nameFace(look.title),
          wordFace: nameFace(look.text),
        })
      : words.ours;

  return (
    <LookChange
      action={words.action}
      after={{ label: words.after, said: say(item.after) }}
      before={{ label: isDecided ? words.before : words.now, said: say(item.before) }}
      dark={words.dark}
      item={item}
    />
  );
}
