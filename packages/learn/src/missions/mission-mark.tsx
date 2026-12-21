"use client";

import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { KindMark, type LearnKind } from "../_components/kind-tile";
import { DoneMark } from "../_components/status-mark";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GoalMission } from "./mission-links";

type MissionKind = GoalMission["kind"];

const MISSION_MARKS = {
  askBuddy: "buddy",
  call: "conversation",
  challenge: "trickster",
  essay: "essay",
  finishChapter: "lesson",
  mock: "mock",
  practice: "practice",
  practiceMistakes: "practice",
  pronunciation: "review",
  review: "review",
  somethingNew: "lesson",
  weakSpot: "practice",
  weeklyChallenge: "challenge",
} as const satisfies Readonly<Record<MissionKind, LearnKind | "buddy" | "trickster">>;

const MARK_SIZES = { character: "size-4", done: "size-3.5" } as const;

export function MissionMark({
  buddy,
  done,
  kind,
}: {
  buddy: LearnBuddy | null;
  done: boolean;
  kind: MissionKind;
}) {
  const mark = MISSION_MARKS[kind];

  if (done) {
    return <DoneMark className={MARK_SIZES.done} />;
  }

  if (mark === "trickster") {
    return <TricksterFace className={MARK_SIZES.character} />;
  }

  if (mark === "buddy") {
    return <BuddyArt buddy={buddy} className={MARK_SIZES.character} view="face" />;
  }

  return <KindMark kind={mark} />;
}
