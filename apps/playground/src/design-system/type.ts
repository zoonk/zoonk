/** The sizes live in `packages/ui/src/styles/theme.css` (`@utility text-*`) and Tailwind's scale. */

export type TypeRole = {
  className?: string;
  component?: "PageSectionTitle";
  name: string;
  sample: string;
  use: string;
};

export const TYPE_ROLES: readonly TypeRole[] = [
  {
    className: "text-display",
    name: "Display",
    sample: "Learn anything, at your level",
    use: "The landing's one promise and its closing question. 40px on a phone, 64px from `sm`, 84px from `xl`.",
  },
  {
    className: "text-headline",
    name: "Headline",
    sample: "Quantum physics from scratch",
    use: "A course's, chapter's or lesson's name on its public page. 34px, 48px from `sm`.",
  },
  {
    className: "text-title",
    name: "Title",
    sample: "Practice",
    use: "An app page's or a task's title (`PageTitle`, `DetailTitle`).",
  },
  {
    className: "text-lg font-semibold leading-tight",
    name: "Sheet title",
    sample: "Adjust your plan",
    use: "A sheet's, a dialog's or a side sheet's title (18px), set by `DrawerTitle`, `DialogTitle` and `SheetTitle`.",
  },
  {
    className: "text-section",
    name: "Section",
    sample: "Example plan",
    use: "A public page's part, a real title in sentence case with a mono detail beside it.",
  },
  {
    component: "PageSectionTitle",
    name: "Section in the app",
    sample: "This week",
    use: "An app page's block (`PageSectionTitle`): sentence case, the body's size, firmer.",
  },
  {
    className: "text-lead",
    name: "Lead",
    sample: "From the math physics uses to the atom, one short lesson at a time.",
    use: "A public page's promise under its name, in the muted step.",
  },
  {
    className: "text-sm",
    name: "Body",
    sample: "Lessons, reviews and practice in the order that fits your week.",
    use: "Running text in the app (14px); public pages use 15px.",
  },
  {
    className: "text-xl",
    name: "Question",
    sample: "Which of these is a prime number?",
    use: "A question's stem on every task (20px), firmer than the body.",
  },
  {
    className: "text-reading",
    name: "Reading",
    sample: "A photon is the smallest amount of light there can be.",
    use: "What a learner reads to answer or reply: an answer option, feedback, a chat message, a public page's body (15px).",
  },
  {
    className: "text-block",
    name: "Block",
    sample: "for fruta in frutas: print(fruta)",
    use: "A program or a table set into text, in its face: 4px under the text around it and never under 14px, so 14px in a lesson on a phone and 16px where its text is 20px.",
  },
  {
    className: "text-compact",
    name: "Compact",
    sample: "Adjust plan",
    use: "Small controls and navigation: a 30px button, the sidebar, a tab, a crumb, an aside's rows (13px).",
  },
  {
    className: "text-2xs",
    name: "Small",
    sample: "3 of 12",
    use: "The smallest text: a chip, a chart's axis, a count in a mark (11.5px). Nothing is smaller.",
  },
  {
    className: "text-label",
    name: "Label",
    sample: "Try a lesson · free",
    use: "Uppercase, only inside a panel (a stat tile, a sheet). A page's parts get titles.",
  },
  {
    className: "text-readout",
    name: "Readout",
    sample: "43",
    use: "One big number per block (`BigQuantity`), tabular, its unit small and muted. 40px in the app, 48px for a step's one big thing (`StepTitleNumber`, a letter being learned), 56px on public pages.",
  },
  {
    className: "font-mono text-xs tabular-nums",
    name: "Mono",
    sample: "MON, OCT 26 · 3 lessons · 11 min",
    use: "Comparable figures and compact facts such as durations, counts and dates.",
  },
];

export const TYPE_RULES: readonly string[] = [
  "Geist for words, Geist Mono for data (`font-sans`, `font-mono`); no other family. Writing and quoting are words too: an essay's box, a typed answer and a quoted source are Geist, never a serif.",
  "The one exception is a formula: KaTeX's MathML keeps a math face, a serif, because math has its own conventions (italic variables, upright operators, fractions, stretchy brackets) that Geist can't set. Numbers in a sentence stay in the sentence's face; only real formulas take it.",
  "Use Geist with tabular figures for large readouts and every value in a list of settings or properties, including dates. Keep a whole phrase in the text face. Use Geist Mono for figures people compare, like mock durations, and compact data like a date beside a result or a points amount in a facts line.",
  "Every size is a role's. Use `text-readout` for the leading figure and `text-readout-public` for the larger public size.",
  "Three weights, by name: 400 (`font-normal`), 500 (`font-medium`), 600 (`font-semibold`). No code writes a weight as a number; a button's label is 500 at every size.",
  "Three levels of type in a block at most: the main thing, its supporting line, its meta.",
  "Titles, not labels: a page's parts are named by sentence-case titles; uppercase labels live only inside panels.",
];
