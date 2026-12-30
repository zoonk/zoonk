import { toWords } from "@/lib/words";
import {
  type DraftedArea,
  type DraftedLesson,
  type DraftedScreen,
} from "@zoonk/ai/tasks/brands/drafted-lesson";
import { withoutBold } from "@zoonk/utils/bold-parts";

/** Room over the prompts' own 120, which no text is cut to. */
const MAX_LINE = 140;
const MAX_TITLE_WORDS = 10;
const MAX_BUTTON_WORDS = 5;

/** How many times larger or smaller than the control a box can be and still point at it. */
const MAX_SIZE_RATIO = 3.5;

export type Box = readonly [x: number, y: number, width: number, height: number];

export type ExpectedStep = {
  /** What a lesson without it leaves someone wondering. */
  name: string;
  /** What to press, for a step whose picture has to mark it. */
  press?: Box;
};

export type Check = { passed: boolean; problem: string };

function holds({ height, width, x, y }: DraftedArea, point: { x: number; y: number }): boolean {
  return point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height;
}

const centerOf = ({ height, width, x, y }: DraftedArea) => ({
  x: x + width / 2,
  y: y + height / 2,
});

export function isOnControl({
  control: [x, y, width, height],
  press,
}: {
  control: Box;
  press: DraftedArea;
}): boolean {
  const control = { height, width, x, y };
  const ratio = (press.width * press.height) / (width * height);

  return (
    holds(control, centerOf(press)) &&
    holds(press, centerOf(control)) &&
    ratio <= MAX_SIZE_RATIO &&
    ratio >= 1 / MAX_SIZE_RATIO
  );
}

/** What someone at the company would have to fix in every lesson, whatever it was made from. */
export function checkLessonWords({
  button,
  screens,
  title,
}: DraftedLesson<DraftedScreen>): Check[] {
  const long = screens.filter(({ line }) => withoutBold(line).length > MAX_LINE);
  const marked = screens.filter(({ line }) => line.split("**").length > 3);

  return [
    { passed: long.length === 0, problem: `Too long: ${long.map(({ line }) => line).join(" | ")}` },
    {
      passed: marked.length === 0,
      problem: `Bold more than once: ${marked.map(({ line }) => line).join(" | ")}`,
    },
    {
      passed: screens.every(({ line, shows }) => line !== "" && shows !== ""),
      problem: "A screen without its words",
    },
    {
      passed: title !== "" && toWords(title).length <= MAX_TITLE_WORDS && !title.includes(":"),
      problem: `Not a title: ${title}`,
    },
    {
      passed: button !== "" && toWords(button).length <= MAX_BUTTON_WORDS,
      problem: `Not a button: ${button}`,
    },
  ];
}

/** Whether a step's own screen marks its control. A step with no control to mark always passes. */
export function checkPress(
  { name, press }: ExpectedStep,
  screens: readonly DraftedScreen[],
): Check {
  const passed =
    !press ||
    screens.length === 0 ||
    screens.some((screen) => screen.press && isOnControl({ control: press, press: screen.press }));

  return { passed, problem: `Marks the wrong place, or none: ${name}` };
}

export const LESSON_CRITERIA = [
  {
    expectations:
      "Read the lesson as someone who has the product and never did this. Notice a step they'd get stuck on because it's missing, and a screen that only says what an obvious button already says.",
    id: "earnsItsScreen",
    label: "Every screen says what they couldn't guess",
  },
  {
    expectations:
      "Hold each line against its own picture and what the material says. Notice a claim neither shows, a name the product doesn't use, and a line about another picture.",
    id: "true",
    label: "True of its picture",
  },
];
