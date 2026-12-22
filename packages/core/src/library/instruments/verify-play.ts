import { type ActivityIssue } from "../activities/define-activity-template";
import { issue } from "../activities/templates/_utils/template-helpers";
import { type ChordName, type Instrument, type NoteName } from "./contract";
import { findInstrument } from "./find-instrument";
import { type PlayFields } from "./play-contract";
import { scorePlayOn } from "./score-play";

/** What a learner can already play when they meet a set. */
export type TaughtSounds = { chords: readonly ChordName[]; notes: readonly NoteName[] };

function everTaught(instrument: Instrument): TaughtSounds {
  return { chords: "chords" in instrument ? instrument.chords : [], notes: instrument.notes };
}

function untaughtIssues(fields: PlayFields, { chords, notes }: TaughtSounds): ActivityIssue[] {
  return fields.parts.flatMap((part, partIndex) =>
    part.steps.flatMap(({ sound }, index) => {
      const path = `fields.parts.${partIndex}.steps.${index}`;

      if (sound.kind === "note" && !notes.includes(sound.note)) {
        return [issue("inconsistentFields", path, `${sound.note} hasn't been taught yet`)];
      }

      if (
        sound.kind === "chord" &&
        !chords.some(({ quality, root }) => quality === sound.quality && root === sound.root)
      ) {
        const chord = `${sound.root} ${sound.quality}`;
        return [issue("inconsistentFields", path, `${chord} hasn't been taught yet`)];
      }

      return [];
    }),
  );
}

function partIssues({ parts }: PlayFields): ActivityIssue[] {
  const keys = parts.map((part) => part.key);

  return [
    new Set(keys).size !== keys.length &&
      issue("inconsistentFields", "fields.parts", "A part is listed twice"),
    ...parts.map(
      (part, index) =>
        part.steps.every(({ sound }) => sound.kind === "rest") &&
        issue("missingInteraction", `fields.parts.${index}.steps`, "A part needs a sound to play"),
    ),
  ].filter((item) => item !== false);
}

/** `taught` narrows what the instrument's whole path teaches to what the lessons so far have. */
export function verifyPlayOn(
  instrument: Instrument,
  fields: PlayFields,
  taught: TaughtSounds = everTaught(instrument),
): ActivityIssue[] {
  return [
    ...partIssues(fields),
    ...untaughtIssues(fields, taught),
    ...scorePlayOn(instrument, fields).problems.map(({ message, path }) =>
      issue("inconsistentFields", path, message),
    ),
  ];
}

export function verifyPlay(fields: PlayFields, taught?: TaughtSounds): ActivityIssue[] {
  const instrument = findInstrument(fields.instrument);

  return instrument
    ? verifyPlayOn(instrument, fields, taught)
    : [
        issue(
          "inconsistentFields",
          "fields.instrument",
          `The ${fields.instrument} has no positions yet`,
        ),
      ];
}
