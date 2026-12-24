import { type ActivityContentFor } from "../../activity-templates";
import {
  chordPitchClasses,
  isKeyboardMelody,
  notesPitchClasses,
  pitchSpelling,
  sortedUnique,
} from "../../templates/_utils/music";
import { displayNoteName } from "../../templates/_utils/note-names";
import { type GuideTurn } from "../guide-contract";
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

/** From one chord to another, a note at a time. Any other task is the whole keyboard's. */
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
  const removed = start.filter((pitch) => !target.includes(pitch));
  const added = target.filter((pitch) => !start.includes(pitch));

  if (
    fields.byEar ||
    !fields.instruments.includes("piano") ||
    isKeyboardMelody(fields) ||
    removed.length === 0 ||
    removed.length !== added.length
  ) {
    return { turns: [] };
  }

  const changes = removed.flatMap((from, index): GuideTurn[] => {
    const to = added[index] ?? from;
    const gone = new Set(removed.slice(0, index));
    const before = [...start.filter((pitch) => !gone.has(pitch)), ...added.slice(0, index)];
    const between = before.filter((pitch) => pitch !== from);

    return [
      {
        ask: words.whichNote,
        id: `from:${from}`,
        move: tap(
          before.map((pitch) => ({
            id: String(pitch),
            isCorrect: pitch === from,
            line: pitch === from ? null : words.stays(name(pitch)),
            scene: pitch === from ? pressed(between) : null,
            text: name(pitch),
          })),
          words.notHere,
        ),
        scene: pressed(before),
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
    ];
  });

  return {
    opening: pressed(start),
    press: "listen",
    turns: [...changes, finish(content, pressed(target)), freeTool(words.free)],
  };
};
