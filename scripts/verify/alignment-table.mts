/**
 * The shared pieces whose parts must line up, and how. Each piece names its parts by the
 * `data-slot`s the pieces carry; Android and Apple name the same parts and relationships.
 * Failures come only from these declarations; an inferred group is a discovery lead.
 */
export const PART_NAMES = ["band", "end", "label", "lead", "mark", "note", "value"] as const;

export type Part = (typeof PART_NAMES)[number];

export type Relation =
  | "end-edge"
  | "even"
  | "gap"
  | "helper"
  | "label-start"
  | "lead-start"
  | "line"
  | "mark-axis"
  | "room"
  | "type";

/** How the web finds a piece in the page: selectors, as the pieces' `data-slot`s name them. */
export type WebPiece = {
  /** The group's element. */
  group: string;
  /**
   * Its rows, from the group; a row inside another of the same group isn't one. `:scope` alone:
   * the group is its one row (a control holding a glyph and its words).
   */
  rows: string;
  /** Each part, inside a row. */
  parts: Partial<Record<Part, string>>;
  /** Inside the group: the drawn track whose end is the group's end edge, where it has one. */
  bar?: string;
  /** Parts the group holds outside its rows (a bar's note over its buttons), read from the group. */
  groupParts?: Partial<Record<Part, string>>;
  /** Its rows are those that draw words, and a group with none has nothing to compare. */
  words?: boolean;
  /**
   * Inside a row, rows of its own the group divides with its others (a radio group's choices
   * above a list's last row): the row is read as them.
   */
  nested?: string;
};

/**
 * A piece every platform names the same in its captures. A native-only piece has no `web`; its
 * relations still come from here, since this table is the one place they're declared.
 */
type Piece = { name: string; relations: Relation[]; web?: WebPiece };

const SELECT_ROW_CHEVRON = "svg.lucide-chevrons-up-down";

/** The glyph of an icon button that ends a row, whatever it draws ("…", a pencil), never its spinner. */
const END_ICON_BUTTON =
  "[data-size^=icon]:last-child:not([data-slot=list-row-leading] *, [data-slot=list-row-content] *, [data-slot=list-row-trailing] *) svg:not([data-slot=busy-spinner] *)";

const LIST_PARTS = {
  end: `${END_ICON_BUTTON}, svg.lucide-chevron-right, [data-slot=row-play] svg.lucide-play, [data-slot=row-outside] svg.lucide-external-link, svg.lucide-bookmark, ${SELECT_ROW_CHEVRON}, [data-slot=fold-chevron], [data-slot=radio-group-item], [data-slot=checkbox], [role=switch]`,
  label: "[data-slot=list-row-title]",
  lead: "[data-slot=list-row-lead]",
  mark: "[data-slot=list-row-leading], [data-slot=list-row-icon]",
  // A line under the label: a description, or a progress bar, which has no words.
  note: "[data-slot=list-row-description], [data-slot=coverage-bar]",
  value: `[data-slot=list-row-trailing]:not(:has(> ${SELECT_ROW_CHEVRON})), [data-slot=list-row-trailing]:has(> ${SELECT_ROW_CHEVRON}) > :not(svg)`,
} satisfies WebPiece["parts"];

/**
 * A row is what ListGroup divides: the group's children, or the items of one list inside.
 */
export const LIST_GROUP = {
  group: "[data-list]",
  rows: ":scope > :not(ol, ul), :scope > :is(ol, ul) > *",
};

const PIECES: Piece[] = [
  {
    name: "list-group",
    relations: [
      "label-start",
      "lead-start",
      "mark-axis",
      "end-edge",
      "gap",
      "type",
      "line",
      "helper",
    ],
    web: { ...LIST_GROUP, nested: ":scope > [data-slot=choice-row]", parts: LIST_PARTS },
  },
  {
    name: "choice-list",
    relations: ["label-start", "mark-axis", "end-edge", "gap", "type", "helper"],
    web: {
      group:
        "[data-slot=radio-group]:has(> [data-slot=choice-row]), [data-slot=choice-list]:has(> [data-slot=choice-row])",
      // What a choice holds under its row, such as a failed pick's retry: a band of controls
      // between two rows, not a line of words.
      groupParts: { band: "[data-slot=choice-attached]" },
      parts: LIST_PARTS,
      rows: ":scope > [data-slot=choice-row]",
    },
  },
  {
    name: "sidebar",
    relations: ["label-start", "mark-axis"],
    web: {
      group: "[data-slot=sidebar]:not([data-sidebar-collapsed] *)",
      parts: { label: ":scope > :nth-child(2)", mark: ":scope > :first-child" },
      rows: "[data-slot=sidebar-item]",
      // A row whose name hasn't streamed in yet (Buddy's, at a first paint) only holds its room.
      words: true,
    },
  },
  // Collapsed, the sidebar is an icon rail: its labels are for screen readers and its names show
  // in tooltips, so only its icons' axis is compared.
  {
    name: "sidebar-rail",
    relations: ["mark-axis"],
    web: {
      group: "[data-sidebar-collapsed] [data-slot=sidebar]",
      parts: { mark: ":scope > :first-child" },
      rows: "[data-slot=sidebar-item]",
    },
  },
  {
    name: "sidebar-stack",
    relations: ["gap"],
    web: {
      group: "[data-slot=sidebar-section], [data-slot=sidebar-footer]",
      parts: {},
      rows: "[data-slot=sidebar-item], a, button",
    },
  },
  // A plan's stages down one line. No gap: a run of stages nobody outlined yet is a taller row.
  {
    name: "stage-list",
    relations: ["label-start", "mark-axis", "end-edge", "line", "helper"],
    web: {
      group: "[data-slot=stage-list]",
      // A stage's picture ends its row.
      parts: { ...LIST_PARTS, end: "[data-slot=lesson-icon], [data-slot=lesson-icon-drawing]" },
      // The goal's flag stands alone, without words, unless an exam's day is beside it.
      rows: ":scope > li[data-state]:has([data-slot=list-row-title]) > *",
    },
  },
  // A top bar's buttons and text links that are actions share one type. The back link is its own
  // part, quieter by the kit's design, and an icon alone has no type to compare.
  {
    name: "page-top-bar",
    relations: ["type"],
    web: {
      group: "[data-slot=page-top-bar]",
      parts: { label: ":scope" },
      rows: "[data-slot=page-top-end] :is(a, button):not(:has([data-slot=avatar]))",
      words: true,
    },
  },
  // A glyph and the words it goes with in one control (a chip's smiley and its label, #44): one
  // line, the glyph on the middle of the words' capitals.
  {
    name: "glyph-label",
    relations: ["line"],
    web: {
      group: "[data-slot=button]:has(> svg, > [data-icon])",
      parts: { label: ":scope", mark: ":scope > :is(svg, [data-icon])" },
      rows: ":scope",
      words: true,
    },
  },
  // A screen's main action: its note sits as far from its line as its buttons sit from the note,
  // or, over a verdict's band, as the band sits from the note.
  {
    name: "bottom-bar",
    relations: ["room"],
    web: {
      group: "[data-slot=bottom-bar]",
      groupParts: {
        band: ":scope > [data-slot=bottom-bar-band] > *",
        end: ":scope > [data-slot=bottom-bar-row] > *",
        note: ":scope > [data-slot=bottom-bar-note] > div > div",
      },
      parts: {},
      rows: ":scope > [data-slot=bottom-bar-row]",
    },
  },
  // A guess's worked numbers, a small table (#15): the labels start on one edge, and the numbers,
  // ending on one edge before them, share one type.
  {
    name: "guess-workings",
    relations: ["label-start", "type"],
    web: {
      group: "[data-slot=guess-workings]",
      parts: { label: "[data-slot=guess-working-label]", value: "[data-slot=guess-working-value]" },
      rows: ":scope > li",
    },
  },
  // A person's page has one edge for its words: what's under the name, then every job's title. No
  // `line`: a company's mark is on its own line, over the first job there.
  {
    name: "person-timeline",
    relations: ["label-start", "mark-axis"],
    web: {
      group: "[data-slot=page]:has([data-slot=timeline-role])",
      parts: {
        label: ":scope[data-slot=profile-words] > p, [data-slot=timeline-title]",
        mark: "[data-slot=company-mark]",
      },
      rows: "[data-slot=profile-words]:has(> p), [data-slot=timeline-role]",
    },
  },
  // Siblings of one kind side by side share a top and a height (craft E6): a page's stat tiles,
  // and a tab list's tabs, whichever way the list is written.
  {
    name: "stat-tiles",
    relations: ["even"],
    web: { group: "[data-slot=stat-tiles]", parts: {}, rows: ":scope > li" },
  },
  {
    name: "tab-list",
    relations: ["even"],
    web: {
      group: "[role=tablist], [data-slot=tabs-list], [data-tabs]",
      parts: {},
      rows: ":scope > :is(a, button, [role=tab]), :scope > li > :is(a, button)",
    },
  },
  // A row of marks, one a day: declared so it starts and ends on its column (`spanLeads`).
  { name: "week-rings", relations: [] },
  // Android's wait screens name these; the web's wait pieces aren't marked yet.
  { name: "wait-content", relations: ["gap"] },
  { name: "generation-wait", relations: ["gap"] },
];

/** Each piece's declared relations, by the name every platform's captures use. */
export const DECLARATIONS = new Map(
  PIECES.map((piece) => [piece.name, new Set<string>(piece.relations)]),
);

/**
 * Controls that can be a main action. One is filled when the shared button's variant says so: each
 * variant of `buttonVariants` declares `--button-variant`, on a `Button` and on a link drawn as one
 * alike. One filled action per surface. A link with the same words to the same place, or a button
 * whose piece names its action (`data-action-name`, a goal box drawn at a page's top and its end),
 * offered again counts once; every other action counts, each submit button included, except a
 * composer's send (`composer-send`): a control of its input, not the screen's action (craft D4).
 */
const ACTIONS = "a, button:not([data-slot=composer-send]), [role=button]";

/** What covers the page and becomes the surface its own actions are counted on. */
const SURFACES =
  "[role=dialog][aria-modal=true], [role=alertdialog], [data-slot=dialog-content], [data-slot=drawer-popup], [data-slot=drawer-viewport] > [role=dialog]";

/**
 * The page's columns (craft E7): a drawn box starts and ends on its closest column's content edges,
 * or bleeds as E7 allows. A frame's main column, the column beside an aside, the aside and what a
 * page draws in its room, `Page`, and a task's body and its side pane. A `FaceWall` stands its faces
 * on the column and centers each name under its face, so a name has the wall's own room.
 */
const COLUMNS =
  "[data-slot=learn-shell-main], [data-slot=face-wall], [data-slot=page-with-aside] > div, [data-slot=page-aside], [data-slot=page], [data-slot=task-body], [data-slot=task-aside-body], [data-slot=task-aside-content]";

/** What `readAlignment` reads a web page by. */
export const WEB_TABLE = {
  actions: ACTIONS,
  columns: COLUMNS,
  pieces: PIECES.flatMap((piece) => (piece.web ? [{ name: piece.name, web: piece.web }] : [])),
  pinned: "[data-slot=bottom-bar]",
  surfaces: SURFACES,
};
