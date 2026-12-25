import { type ActivityContentFor } from "../../activity-templates";
import {
  chordPitchClasses,
  isKeyboardMelody,
  notesPitchClasses,
  pitchSpelling,
  sortedUnique,
} from "../../templates/_utils/music";
import { displayNoteName } from "../../templates/_utils/note-names";
import { type GuideBuilder, finish, freeTool, tap, tool } from "../guide-turns";

type Fields = ActivityContentFor<"keyboardFretboard">["fields"];

const KEYS = Array.from({ length: 12 }, (_, pitch) => pitch);

function pitchesOf(target: Fields["target"] | undefined): number[] {
  if (!target) {
    return [];
  }

  const pitches =
    target.kind === "chord"
      ? chordPitchClasses(target.root, target.quality)
      : notesPitchClasses(target.notes);

  return sortedUnique(pitches ?? []);
}

/**
 * From one chord to another by one note. With more to change any of them could come next, so that
 * and any other task is the whole keyboard's.
 */
export const keyboardFretboardGuide: GuideBuilder<"keyboardFretboard"> = ({
  content,
  language,
  words,
}) => {
  const { fields } = content;
  const spell = pitchSpelling([fields.target, fields.start]);
  const name = (pitch: number) => displayNoteName(spell(pitch), language);

  // One instrument at a time: the free tool shows the notes on both.
  const pressed = (pitches: readonly number[]) => [
    tool({ fields: { ...fields, instruments: ["piano"] }, work: { pressed: pitches } }),
  ];

  const start = pitchesOf(fields.start);
  const target = pitchesOf(fields.target);
  const [from, ...otherRemoved] = start.filter((pitch) => !target.includes(pitch));
  const [to, ...otherAdded] = target.filter((pitch) => !start.includes(pitch));

  if (
    fields.byEar ||
    !fields.instruments.includes("piano") ||
    isKeyboardMelody(fields) ||
    from === undefined ||
    to === undefined ||
    otherRemoved.length > 0 ||
    otherAdded.length > 0
  ) {
    return { turns: [] };
  }

  const between = start.filter((pitch) => pitch !== from);

  return {
    opening: pressed(start),
    press: "listen",
    turns: [
      {
        ask: words.whichNote,
        id: `from:${from}`,
        move: tap(
          start.map((pitch) => ({
            id: String(pitch),
            isCorrect: pitch === from,
            line: pitch === from ? null : words.stays(name(pitch)),
            scene: pitch === from ? pressed(between) : null,
            text: name(pitch),
          })),
          words.notHere,
        ),
        scene: pressed(start),
        tell: content.prompt,
      },
      {
        ask: words.whereTo,
        id: `to:${to}`,
        move: tap(
          KEYS.filter((pitch) => !between.includes(pitch)).map((pitch) => ({
            id: String(pitch),
            isCorrect: pitch === to,
            line: words.thatIs(name(pitch)),
            scene: pitch === to ? pressed([...between, to]) : null,
            text: name(pitch),
          })),
          words.notHere,
        ),
        scene: pressed(between),
        tell: content.prompt,
      },
      finish(content, pressed(target)),
      freeTool(words.free),
    ],
  };
};
