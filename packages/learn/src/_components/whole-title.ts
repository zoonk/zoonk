/**
 * A page's title and what ends its row, a number or a button. They stay beside each other while the title's longest
 * word fits, and what ends the row goes under it otherwise: a title never breaks inside a word to make room, which
 * a long word in German or Polish would.
 */
export const WHOLE_TITLE_ROW_CLASS = "flex-wrap gap-y-2";
/** The title's side of the row. */
export const WHOLE_TITLE_SIDE_CLASS = "grow basis-[min-content]";
/** The title itself. */
export const WHOLE_TITLE_CLASS = "wrap-break-word";
