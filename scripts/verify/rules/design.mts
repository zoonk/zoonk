import { type Rule, SCREEN, UI } from "./shared.mts";

export const DESIGN_RULES: Rule[] = [
  {
    files: SCREEN,
    line: /\bt(?:\.rich)?\(|\bmessage:|>\{(?!children\b)[^{}]+\}<\/|\bText\(|\bLabel\(|\bstringResource\(/u,
    name: "Words on a screen",
    question:
      'For each one the interface adds to an app screen (never lesson or question text): what would a learner do wrong without it? "Nothing" means it goes, or becomes the accessible name. A name beside a mark, a unit or a noun on a number, a longer label or a line that says what something is makes the screen worse (zoonk-design\'s Words, An "unclear" finding).',
    role: "design",
  },
  {
    files: UI,
    line: /#[0-9a-f]{3,8}\b|\brgba?\(|\boklch\(|\b(?:bg|text|border|ring|fill|stroke)-\[#/iu,
    name: "Raw color",
    question:
      "Which design-system token means this? A color outside the tokens has no meaning and breaks in dark mode and more contrast.",
    role: "design",
  },
  {
    files: UI,
    line: /\b[a-z-]+-\[\d+(?:\.\d+)?(?:px|rem)\]/u,
    name: "One-off size",
    question:
      "Is there a token or scale step for this size or spacing (the 4px scale, the type roles)?",
    role: "design",
  },
  {
    files: SCREEN,
    line: /(?<![\w-])(?:border(?:-[bestxylr])?|divide-[xy])(?:-(?:2|4|8))?(?=[\s"'`]|$)|<(?:Separator|hr)\b|\b(?:Horizontal|Vertical)?Divider\(|\.(?:border|strokeBorder)\(|\bBorderStroke\(/u,
    name: "A line on a screen",
    question:
      "What two things does each line separate, and would space alone separate them? A line stays only between a list's rows (none over the first or under the last), between two regions with different jobs, on a bar's edge over scrolling content, as a control's own outline, or around one self-contained panel (zoonk-design's \"Space separates\").",
    role: "design",
  },
  {
    files: UI,
    line: /\baria-label=/u,
    name: "Accessible name",
    question:
      "Does the label start with the visible text (label in name)? Otherwise voice control can't find the control by what it shows.",
    role: "design",
  },
  {
    files: UI,
    line: /^(?!.*focus-visible:).*\boutline-none\b/u,
    name: "Focus outline removed",
    question: "Is keyboard focus still visible (a focus-visible ring)?",
    role: "design",
  },
  {
    files: UI,
    line: /\banimate-(?!none)|\bmotion\.|\buseSpring\(|\.animate\(|@keyframes/u,
    name: "Motion",
    question:
      "Which job in zoonk-motion's \"When\" does it do (feedback for a press, a story's beat, a peak, a character's act)? It plays once, for the press that earned it, never holds the next press, and a reload, Back and Reduce Motion show the finished state.",
    role: "design",
  },
  {
    files: UI,
    line: /\bplaySound\(|\bpreloadSounds\(/u,
    name: "Sound",
    question:
      "Is it one sound from the set for one event, on the press that earned it, and silent on a reload, Back and a result opened again (zoonk-motion's sound reference)?",
    role: "design",
  },
  {
    files: UI,
    line: /<VerdictBar\b|<BottomBarBand\b|\bband=\{|\bisCorrect\b/u,
    name: "After a check",
    question:
      "Is everything the check says in the bar's band (`VerdictBar`: a small word, the right answer as its heaviest line, one reason, Explain for the rest), with every option still listed and nothing above the bar moving, arriving or leaving? A board draws the right state in place and passes the keeps-place sweep.",
    role: "design",
  },
  {
    files: UI,
    line: /<(?:Stage|StageObject|ResultStory|SessionStory|Story|MomentHeader|Burst)\b/u,
    name: "Story screen",
    question:
      "Is this one screen of the task's story: one object that draws the fact it celebrates, a title, at most one label or row of three readouts, and one action, in the order core sends the beats?",
    role: "design",
  },
  {
    files: UI,
    line: /\blimitReached\b|\ballowance\b|<SubscribeGate\b|\buseCapWords\b/u,
    name: "Limit",
    question:
      "Is the limit drawn by `LimitRow` where the thing it limits is started, from three left and before the tap, with the day more comes back?",
    role: "design",
  },
];
