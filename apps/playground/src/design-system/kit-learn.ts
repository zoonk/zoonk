/** The pieces a goal's home and the end of its lessons are made of. */
export const LEARN_KIT_PIECES = [
  {
    file: "packages/learn/src/_components/road.tsx",
    id: "road",
    states: [
      { id: "live", label: "Try it" },
      { id: "midway", label: "Midway" },
      { id: "first", label: "The first stage" },
      { id: "trickster", label: "The Trickster's turn" },
      { id: "call", label: "A call's turn" },
      { id: "seen", label: "Another stage" },
      { id: "past", label: "A finished stage" },
      { id: "days", label: "Days left" },
      { id: "end", label: "The end in reach" },
      { id: "last", label: "The last fight" },
      { id: "finished", label: "Finished" },
      { id: "high", label: "High numbers" },
      { id: "buddies", label: "Every buddy" },
      { id: "widths", label: "Every width" },
    ],
    summary:
      "A plan as a road of numbered stages: blue checks behind, the learner's stage large with their buddy on it, the Trickster or a call after every group, the goal's flag at the end. It shows as many places as its width holds, and each opens its stage.",
    title: "Road",
  },
  {
    file: "packages/learn/src/_components/cover.tsx",
    id: "cover",
    states: [
      { id: "lesson", label: "A lesson" },
      { id: "halfway", label: "Left halfway" },
      { id: "lesson-plain", label: "No picture yet" },
      { id: "held", label: "A held lesson" },
      { id: "trickster", label: "The Trickster" },
      { id: "call", label: "A call" },
      { id: "review", label: "Review" },
      { id: "mock", label: "A mock" },
      { id: "essay", label: "An essay" },
      { id: "test", label: "A test" },
      { id: "over", label: "After the exam" },
      { id: "german", label: "Long German" },
      { id: "portuguese", label: "Long Portuguese" },
    ],
    summary:
      "What's next: its picture on its tint, its name, a line and its one action, over the stage's other lessons, waiting ones as line drawings and learned ones in color with a check. On a phone the picture runs to the screen's edges; with room, the words sit beside it.",
    title: "Cover and a stage's lessons",
  },
  {
    file: "packages/learn/src/_components/lesson-picture.tsx",
    id: "lesson-picture",
    states: [
      { id: "color", label: "In color" },
      { id: "drawn", label: "As a line drawing" },
    ],
    summary:
      "A lesson by its picture, in color or as a line drawing in the text color, from the same file. A lesson with none shows a lesson's own mark.",
    title: "Lesson picture",
  },
  {
    file: "packages/learn/src/session/story/story-stage-lesson.tsx",
    id: "stage-lesson",
    states: [
      { id: "live", label: "Try it" },
      { id: "mid", label: "Midway" },
      { id: "first", label: "The first lesson" },
      { id: "last", label: "The stage's last" },
      { id: "one", label: "A stage of one" },
    ],
    summary:
      "Done, for a lesson of a stage: its check lands beside the stage's others, over how many lessons of the goal are done and the Brain Power.",
    title: "A lesson done",
  },
  {
    file: "packages/learn/src/session/story/story-stage-end.tsx",
    id: "stage-end",
    states: [
      { id: "live", label: "Try it" },
      { id: "stage", label: "A stage" },
      { id: "first", label: "The first stage" },
      { id: "trickster", label: "Then the Trickster" },
      { id: "call", label: "Then a call" },
      { id: "decimal", label: "A big exam" },
      { id: "last", label: "The last stage" },
      { id: "long", label: "Long words" },
    ],
    summary:
      "The end of a stage: the buddy hops on to what comes next as the road moves under it, then the goal's percent counts up. Once, for the press that opened it.",
    title: "The end of a stage",
  },
  {
    file: "packages/learn/src/session/next-stop-screen.tsx",
    id: "up-next",
    states: [
      { id: "lesson", label: "A lesson" },
      { id: "plain", label: "No picture yet" },
      { id: "trickster", label: "The Trickster" },
      { id: "call", label: "A call" },
      { id: "mock", label: "A mock" },
      { id: "long", label: "Long words" },
    ],
    summary: "Up next with its cover's picture, its name, its line and Start.",
    title: "Up next",
  },
] as const;
