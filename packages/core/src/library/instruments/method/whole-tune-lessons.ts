import { type Instrument } from "../contract";
import { type TuneId } from "../tunes";
import { type LessonDraft } from "./build-method";
import { type PartWriter } from "./write-parts";

const BASS_INSTRUMENTS = new Set(["bassGuitar", "doubleBass", "tuba"]);

function finale(write: PartWriter) {
  return write.tune("finale", "happy-birthday", { beat: true, tempo: 92 });
}

export function wholeTunes(instrument: Instrument, write: PartWriter): LessonDraft[] {
  const { home } = write;

  return [
    {
      key: "saints",
      play: [
        "hold-and-rest/phrase",
        write.tune("first-half", "when-the-saints", { part: "first", place: home }),
        write.tune("second-half", "when-the-saints", { part: "second", place: home }),
        write.tune("tune", "when-the-saints", { beat: true, place: home, tempo: 84 }),
      ],
      shows: ["first-half"],
    },
    BASS_INSTRUMENTS.has(instrument.id)
      ? {
          key: "bass-line",
          play: [
            "saints/first-half",
            write.notes("roots", "1 1 1 1 | 4 4 4 4 | 5 5 5 5 | 1 1 1 1", {
              beat: true,
              tempo: 66,
            }),
            write.bassLine("under", "when-the-saints", { tempo: 84 }),
          ],
          shows: ["roots"],
        }
      : {
          key: "twinkle-in-time",
          play: [
            "twinkle/middle",
            write.tune("slow", "twinkle", { beat: true, place: home, tempo: 66 }),
            write.tune("tune", "twinkle", { beat: true, place: home, tempo: 88 }),
          ],
          shows: ["slow"],
        },
    {
      key: "happy-birthday",
      play: [
        "next-notes/phrase",
        write.tune("first-half", "happy-birthday", { part: "first" }),
        write.tune("second-half", "happy-birthday", { part: "second" }),
        write.tune("tune", "happy-birthday", { beat: true, tempo: 76 }),
      ],
      shows: ["first-half"],
    },
    {
      key: "concert",
      play: ["ode-in-time/tune", "amazing-grace/tune", "saints/tune", finale(write)],
      shows: [],
    },
  ];
}

/** The chords are in `home`, so a tune played in another key takes its second half in their place. */
function underneath({ every, id, write }: { every: number; id: TuneId; write: PartWriter }) {
  return write.wide === write.home
    ? write.tuneChords("chords", id, { beat: true, every, tempo: 66 })
    : write.tune("second-half", id, { part: "second" });
}

export function wholeSongs(write: PartWriter): LessonDraft[] {
  const { home } = write;

  return [
    {
      key: "saints",
      play: [
        "jump/skip",
        write.tune("first-half", "when-the-saints", { part: "first", place: home }),
        write.tune("tune", "when-the-saints", { place: home }),
        write.tuneChords("chords", "when-the-saints", { beat: true, every: 2, tempo: 66 }),
      ],
      shows: ["first-half"],
    },
    {
      key: "amazing-grace",
      play: [
        "next-notes/walk",
        write.tune("first-half", "amazing-grace", { part: "first" }),
        write.tune("tune", "amazing-grace"),
        underneath({ every: 3, id: "amazing-grace", write }),
      ],
      shows: ["first-half"],
    },
    {
      key: "happy-birthday",
      play: [
        "next-notes/phrase",
        write.tune("first-half", "happy-birthday", { part: "first" }),
        write.tune("tune", "happy-birthday", { beat: true, tempo: 76 }),
        underneath({ every: 1, id: "happy-birthday", write }),
      ],
      shows: ["first-half"],
    },
    {
      key: "concert",
      play: ["ode-in-time/tune", "amazing-grace/tune", "saints/chords", finale(write)],
      shows: [],
    },
  ];
}
