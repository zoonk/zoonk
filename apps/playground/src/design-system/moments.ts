export type Moment = { id: string; summary: string; title: string; where: string };

export const MOMENTS: readonly Moment[] = [
  {
    id: "story",
    summary:
      "A lesson, a set's stop and a notebook practice end on a story: one screen for each thing the work earned, in the order core sends them. Done comes first (the buddy cheering, whatever the score, beside the answers' marks, the mistakes fixed or a score, where the task has them; a lesson that moves its stage on adds a check to the stage's line and says how many of the goal's lessons are done instead; Brain Power counts up in violet), then the week's rings once a day (with the one ask about a daily reminder), a level, Energy, a mission, a new belt, stage or glasses, a certificate, a finished chapter, the end of a stage and the next level, each as one object with its title and at most one line. A screen plays its beat (motion, sound, haptic) once, when Continue first opens it; Back, a reload and another device show it still and silent. The last screen is Up next: the next stop's picture, name and line, its bar holding Back and Start (Fight for the Trickster) and its skip in the header menu. A wait, a write that failed and the free limit are that same screen, shown before any tap.",
    title: "A task's story",
    where:
      "`Story` (`BeatScreen`, `StoryFrame`, `Stage`), then `UpNext`; `PracticeDone` and the lesson's `LessonCompletionMoment` tell it too, and `ResultStory` tells it after a result's own page. Every screen and state: `/kit/show?piece=story`.",
  },
  {
    id: "task-end",
    summary:
      'A result with a page of its own (a round, a quick explanation, a call, a mock, a test) opens the story with that page: its title says what happened ("Practice done"), with a quiet line under it where it has one, then what it earned as readouts (the score in the text color, "3 of 5 right" or, for a pronunciation round judged by how each try sounded, "2 of 3 sounded right"; Brain Power in violet) and its other facts on one mono line ("Review on Oct 28"). Continue then opens what the work earned, one screen each, and the result\'s own way on waits on the last screen there is; with nothing earned the page keeps it. While it saves, a quiet shimmering "Saving your progress…" holds the title\'s place, since the server can still say it isn\'t done, and the main action waits in the bar; an end whose last button sends the work (a round) keeps that button busy until it opens. A result told in steps (a call, a mock, a test) leads with its own anchor and draws its facts with readouts, rows, or a meter. Brain Power\'s number is violet.',
    title: "A task's end",
    where:
      "`MomentHeader` with `MomentReadouts` (`BrainPowerReadout`) inside `ResultStory`; `PendingMoment` (`MomentSavingTitle`, `PendingMainAction`) while it saves. The round's result and `ExplainEnding` both use them.",
  },
  {
    id: "mission",
    summary:
      'A question to the tutor that completed a mission, said in the chat where it happened: "Mission done!" and the violet track filling. A task\'s end tells its missions as a screen of its story instead.',
    title: "A mission done",
    where:
      "`MissionMoment` on its violet-tinted panel (the tutor's chat), `MissionTrack`, `MissionsRing`'s moment; the story's `MissionsBeat`.",
  },
  {
    id: "missions",
    summary:
      "On Learn, the buddy wears the day's missions as a ring, one arc each. The last one closes the ring in violet, with no screen of its own.",
    title: "The missions' ring",
    where: "`MissionsRing`, in `MissionsRow` beside how many are done.",
  },
  {
    id: "challenge",
    summary:
      "The Trickster's own screen. A win: his shield breaks and he falls with the buddy cheering beside him, the prize counts up, with a mark for each answer and the badge beside it. A loss: his laugh, how many answers were right beside how many it takes to win, and the rematch. It plays once with its sound, for the answer that ended the fight; opened again it's still. What the fight earned (missions, a level, a belt) comes on the screens after it.",
    title: "A duel's showdown",
    where:
      "`DuelShowdown` as the story's `duelOutcome` screen (`BeatScreen`), from `CheckpointResultView`.",
  },
  {
    id: "mock",
    summary:
      "A mock's score leads, with its band on the exam's scale when estimated, followed by how each subject went. Its answers follow in a step of their own (on a wide screen, under the score): the answer meter, a tab per outcome and one for the answers marked unsure, each row showing the right answer. What it earned (missions, a level, Energy, a belt, a certificate) follows one screen each, and its way on waits on the last of them.",
    title: "A mock's end",
    where:
      "`MockResultView`'s score step (`ScoreHeading`, `BandScale`, `MockResultBreakdown`) and answers (`MockReview`) as `ResultStory`'s page.",
  },
];

export const MOMENT_RULES: readonly string[] = [
  "One layout, the stage: one object in the middle of the room, a title, then at most one label or one row of up to three readouts, and one action in the bar, which Enter presses. A result with a page of its own (a mock's score, a call's stars) comes first, and what the work earned (a level, Energy, missions, a milestone) follows, one screen each, in the order core sends. No screen stacks two things that were earned, and none is a dialog over the page.",
  "Warmer than everyday screens, never busy: the object is the thing earned, drawn from the learner's real state (the buddy in the belt just earned, the certificate with its title), and a picture never contradicts its title.",
  "Color only by meaning: violet for Brain Power and missions, a belt in its own colors, Energy amber, done blue. Louder means a solid fill or a tint whose color is the reward (the missions panel) and a short motion, never a new color.",
  "Each plays once, with its sound and haptic, when Continue first opens it: Back, a reload and another device show it still and silent, and it's never in the way of the next step.",
  "Every motion has a calm reduced-motion version. Each part that moves is its own element, most with a `data-slot`: `count-up` for Brain Power, `story-mission` with `data-new` for a mission just done, the fills inside `mission-track` in the tutor's chat, `level-belt-newest` for a level and `energy-battery-gain` for Energy. The buddy and the Trickster react with their parts, once (`reaction`), never as one block: `/design/characters` maps each moment to its act.",
];

export const PRINCIPLES: readonly string[] = [
  "One message per screen, in the learner's words: one thing leads, the rest supports it or leaves.",
  "Neutral by default, colored on purpose: tone steps separate, color signals.",
  "Soft colors in the regular theme; strict contrast when the device asks for more.",
  "One meaning per hue, the same on every screen, and never color alone.",
  "The text color is the action and the learner's pick; blue is progress made, up to where the learner is.",
  "Titles, not labels; readouts with meters; fewer boxes.",
  "Modern and quiet like Linear and Vercel: nothing crowded, nothing flashy, except a few earned moments.",
];
