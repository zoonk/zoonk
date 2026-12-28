import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { screen } from "./plan-screen";

export const ACTIVITY_LESSON_SPECS = {
  "en-major-minor-by-ear": {
    canDo: "Hear whether a chord is major or minor",
    description: "Hear the one note that turns a bright major chord into a darker minor one.",
    estimatedMinutes: 3,
    screens: [
      screen({
        brief:
          "Happy birthday sounds bright and a sad film theme sounds dark, often with the same root note. Open with that contrast: one note makes the difference.",
        kind: "hook",
        skills: [],
      }),
      screen({
        brief:
          "A major chord is a root, a major third (4 half steps up) and a fifth: C, E, G. Lower the middle note one half step and you get a minor chord: C, Eb, G. Major sounds bright; minor sounds darker.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        activityTemplate: "keyboardFretboard",
        brief:
          "By ear: the app plays an A minor chord (A, C, E) together, without naming it. The learner picks whether it was major or minor, then sees it on the keys. Tempting wrong answer: major, from not hearing the lowered third.",
        kind: "activity",
        skills: [0],
        visualKind: "template",
      }),
      screen({
        brief:
          "Ask which note changes when C major becomes C minor. Correct: E drops to Eb. Tempting wrong answer: G drops to Gb, the top note.",
        kind: "check",
        skills: [0],
      }),
      screen({
        brief:
          "Maya plays G, B, D on her keyboard for a sad song and it sounds too bright. Ask which single key she should change (B to Bb) and why.",
        kind: "application",
        skills: [0],
      }),
    ],
    skills: [
      {
        description:
          "A major chord's middle note is 4 half steps above the root; lowering it one half step makes the chord minor and darker.",
        example: "C, E, G is C major; C, Eb, G is C minor.",
        hard: false,
        name: "Tell major and minor chords apart",
        topic: "Chords",
        useCase: "Choosing chords that fit the mood of a song you play.",
      },
    ],
    title: "Major or minor?",
  },
  "en-python-input-beginner": {
    canDo: "Write a Python program that asks for values and uses what someone types",
    description:
      "Read what someone types with input(), and turn it into a number with int() before doing math with it.",
    estimatedMinutes: 4,
    screens: [
      screen({
        brief:
          "A café's order screen asks for a product and a quantity, then shows the order back. Ask the learner to guess, without scoring, how a program gets words someone types.",
        kind: "hook",
        skills: [],
      }),
      screen({
        brief:
          'product = input("Product: ") prints the prompt, waits for a line, and stores what was typed as text. Typing tea makes product the text tea.',
        kind: "explanation",
        skills: [0],
      }),
      screen({
        activityTemplate: "codeTracer",
        brief:
          'Trace product = input("Product: "), then quantity = int(input("Quantity: ")), then total = quantity * 2, with the typed lines tea and 3. Watch product, quantity and total; pause on total. Tempting wrong answer: 33, from repeating the text "3" twice without int().',
        kind: "activity",
        skills: [0, 1],
        visualKind: "template",
      }),
      screen({
        brief:
          'Ask what input() gives back when someone types 5. Right: the text "5". Tempting wrong answer: the number 5.',
        kind: "check",
        skills: [1],
      }),
      screen({
        activityTemplate: "codeRunner",
        brief:
          'The learner fixes line 2, cups = input("Cups: "), so it becomes int(input("Cups: ")) and line 3, print(cups * 2), prints 6 when someone types 3. Left as it is, it prints 33.',
        kind: "activity",
        skills: [1],
        visualKind: "template",
      }),
      screen({
        brief:
          "A tip calculator asks for a bill amount and adds 10%. Ask which conversion the line needs before the math, int() or float(), when someone types 12.50.",
        kind: "application",
        skills: [1],
      }),
    ],
    skills: [
      {
        description:
          "Read a line someone types with input(), which prints its prompt and returns the line as text.",
        example: 'name = input("Name: ") stores Ana when someone types Ana.',
        hard: false,
        name: "Read typed input with input()",
        topic: "Input",
        useCase: "Asking a user for their name, an amount or a choice.",
      },
      {
        description:
          "Turn typed text into a number with int() or float() before doing math with it.",
        example: 'int(input("Age: ")) gives the number 30 when someone types 30.',
        hard: false,
        name: "Convert typed text to numbers",
        topic: "Input",
        useCase: "Adding up quantities or prices someone types.",
      },
    ],
    title: "Read what someone types with input()",
  },
  "en-python-range-beginner": {
    canDo: "Make a Python loop run exactly the numbers you want",
    description:
      "Read range(start, stop) as counting up to but not including stop, and fix loops that stop one number early.",
    estimatedMinutes: 4,
    screens: [
      screen({
        brief:
          "A loop meant to print the numbers 1 to 5 prints only 1 to 4. Ask the learner to guess, without scoring, why the last number goes missing.",
        kind: "hook",
        skills: [],
      }),
      screen({
        brief:
          "range(start, stop) starts at start and stops before stop: range(1, 5) gives 1, 2, 3, 4. To reach 5, the stop is 6. The count of numbers is stop minus start.",
        kind: "explanation",
        skills: [0],
        visual:
          "The numbers 1 to 6 on a line, with range(1, 5) highlighting 1 to 4 and 5 left out.",
        visualKind: "picture",
      }),
      screen({
        brief:
          "Ask what for n in range(2, 6): print(n) prints. Tempting wrong answer: 2, 3, 4, 5, 6. Right: 2, 3, 4, 5, because the stop isn't included.",
        kind: "check",
        skills: [0],
      }),
      screen({
        activityTemplate: "codeRunner",
        brief:
          "The learner fixes a Python loop that should print the numbers 1 to 5, one per line, but uses range(1, 5). Only the loop line is editable. Likely mistakes: range(0, 5), which prints 0 to 4, and range(1, 5) left as it is.",
        kind: "activity",
        skills: [0],
        visualKind: "template",
      }),
      screen({
        brief:
          "A countdown uses for n in range(10, 0, -1). Ask what the last number printed is. Tempting wrong answer: 0. Right: 1, because the stop is still left out when counting down.",
        kind: "application",
        skills: [0],
      }),
    ],
    skills: [
      {
        description:
          "Choose start and stop values for range() so a loop covers exactly the numbers needed, remembering the stop is left out.",
        example: "for n in range(1, 6): print(n) prints 1, 2, 3, 4 and 5.",
        hard: false,
        name: "Choose range() bounds for a loop",
        topic: "Loops",
        useCase: "Looping over pages, days or items without skipping the last one.",
      },
    ],
    title: "Count with range() in Python",
  },
  "en-tree-key-beginner": {
    canDo: "Name a common tree from one of its leaves with a simple key",
    description:
      "Tell needles from broad leaves, then use a key one question at a time to name pines, spruces, oaks and maples.",
    estimatedMinutes: 4,
    screens: [
      screen({
        brief:
          "In a park, two trees look alike from far away, but one keeps its leaves all winter. Ask the learner to guess, without scoring, which part of a tree gives it away fastest.",
        kind: "hook",
        skills: [],
      }),
      screen({
        brief:
          "A tree key asks one question at a time about what you can see. First: needles or broad leaves? Needles in bundles mean a pine; single needles on the twig mean a spruce or fir. Broad leaves with rounded lobes mean an oak; pointed lobes mean a maple.",
        kind: "explanation",
        skills: [0],
        visual:
          "A simple tree key drawn as branches: needles or broad leaves, then bundles or single needles, then rounded or pointed lobes.",
        visualKind: "picture",
      }),
      screen({
        brief:
          "Show a twig with long needles growing in bundles of two and ask which tree the key leads to. Likely mistake: stopping at needles and saying spruce, without checking whether they grow in bundles.",
        kind: "check",
        skills: [0],
        visual: "A pine twig with long needles growing in bundles of two, close up.",
        visualKind: "picture",
      }),
      screen({
        brief:
          "Ask which question a key should ask first about a maple leaf. Tempting wrong answer: whether its lobes are pointed. Right: whether it has needles or broad leaves, because a key narrows from the broadest feature down.",
        kind: "check",
        skills: [0],
      }),
      screen({
        brief:
          "On a walk, a friend finds a broad leaf with rounded lobes. Ask which tree the key leads to and why. Right: an oak, because broad leaves with rounded lobes lead there.",
        kind: "application",
        skills: [0],
      }),
    ],
    skills: [
      {
        description:
          "Use a branching key one question at a time, from the broadest feature to the finest, to name a common tree from a leaf.",
        example: "Needles in bundles of two lead to a pine; single needles lead to a spruce.",
        hard: false,
        name: "Name a tree with a leaf key",
        topic: "Identifying trees",
        useCase: "Naming trees on a walk or in a park from one leaf.",
      },
    ],
    title: "Name a tree from one leaf",
  },
  "en-ux-goals-spot-ai": {
    canDo: "Write a UX goal that names the change without naming a solution",
    description:
      "State what should change in people's experience before choosing a design, and catch a goal that hides a solution.",
    estimatedMinutes: 4,
    screens: [
      screen({
        brief:
          "A team writes the goal 'Add a progress bar to checkout'. Ask the learner to guess, without scoring, whether that is a goal or a solution. Answer: a solution.",
        kind: "hook",
        skills: [],
      }),
      screen({
        brief:
          "A UX goal names the change in people's experience ('fewer people give up at payment'), not the design that might cause it ('add a progress bar'). Explain with the checkout example.",
        kind: "explanation",
        skills: [0],
      }),
      screen({
        brief:
          "Ask which of three statements is a UX goal. Tempting wrong answer: 'Redesign the payment button', a solution phrased like a goal.",
        kind: "check",
        skills: [0],
      }),
      screen({
        activityTemplate: "findError",
        brief:
          "Spot the AI's mistake: a designer asked an AI assistant to turn interview notes into a UX goal for a food delivery app. The assistant's four steps read the notes, find that people abandon orders when the delivery fee appears late, then in step 2 decide the goal is 'show the fee on the home screen' (the mistake: a solution, not a change in experience), and in steps 3 and 4 build the success measure and the summary on that wrong goal.",
        kind: "activity",
        skills: [1],
        visualKind: "template",
      }),
      screen({
        brief:
          "Application: in a banking app, support tickets show people can't find where to change their card limit. Ask the learner to pick the UX goal among options that mix goals and solutions.",
        kind: "application",
        skills: [0, 1],
      }),
    ],
    skills: [
      {
        description:
          "Write a goal that names the change in people's experience, not the design that might cause it.",
        example: "'Fewer people give up when the fee appears' instead of 'Add a fee banner'.",
        hard: false,
        name: "Write a UX goal without a solution",
        topic: "UX goals",
        useCase: "Agreeing with a product team on what a redesign must change before designing it.",
      },
      {
        description: "Tell a real UX goal from a proposed solution written as if it were a goal.",
        example:
          "'Redesign the button' is a solution; 'people finish payment on the first try' is a goal.",
        hard: false,
        name: "Tell a UX goal from a proposed solution",
        topic: "UX goals",
        useCase: "Reviewing a brief or an AI assistant's summary before a design sprint.",
      },
    ],
    title: "Writing UX goals",
  },
} satisfies Record<string, LessonSpec>;
