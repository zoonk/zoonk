"use client";

import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import { pitchSpelling } from "@zoonk/core/library/activities/templates/_utils/music";
import { useExtracted } from "next-intl";
import { type ActivityCheckedProps } from "../activity-renderer";
import { GuitarMirror } from "./guitar-mirror";
import { expectedPitches, targetPitches } from "./keyboard-fretboard-notes";

/** A hand shape that plays the answer, for a neck that keeps the learner's own notes on it. */
export function KeyboardFretboardExplain({ content }: ActivityCheckedProps<"keyboardFretboard">) {
  const t = useExtracted();
  const { fields } = content;

  return (
    <GuitarMirror
      caption={t("One way to play the answer")}
      kindOf={() => "correct"}
      pitches={expectedPitches(getActivityExpected(content), targetPitches(fields.target))}
      spell={pitchSpelling([fields.target, fields.start])}
    />
  );
}
