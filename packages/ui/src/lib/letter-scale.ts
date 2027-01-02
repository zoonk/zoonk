import { type CSSPropertiesWithVariables } from "./css-variables";

/**
 * For a drawing's root: the app's own classes then measure in its letters (`p-4` is one `em`), so one
 * font size draws the whole picture bigger or smaller and it needs no sizes of its own.
 */
export const LETTER_SCALE: CSSPropertiesWithVariables = {
  "--radius": "0.6em",
  "--spacing": "0.25em",
};
