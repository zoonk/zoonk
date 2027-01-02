import { defineRule } from "@oxlint/plugins";
import { classSource, elementName, literalProp } from "../utils/jsx.js";

/** The main action's own pieces, drawn filled at a screen's size unless a prop says otherwise. */
const MAIN = new Set(["EnterButton", "EnterLink", "OnboardingPrimaryButton", "TaskMainButton"]);

const SCREEN_SIZE = /^(?:lg|xl)$/u;
const VARIANTS = /buttonVariants\(\{(?<options>[^}]*)\}\)/u;

/**
 * What holds its own action by a rule of its own: a screen's bar and what a bar is made of, whatever
 * opens over the page, and a self-contained thing on it (a card, a row, a field's box, a notice, Learn's next lesson).
 */
const HOLDS_ITS_ACTION =
  /(?:Actions|Bar|Box|Card|Composer|CoverFrame|Dialog|DoorPage|Drawer|Field|Footer|Notice\w*|Popup|Row|Sheet|Suggestion\w*|Surface|Toast|li|td)$/u;

function isMainAction(context, node) {
  const name = elementName(node);
  const size = literalProp(node, "size");
  const variant = literalProp(node, "variant");

  if (MAIN.has(name)) {
    return size === null || SCREEN_SIZE.test(size);
  }

  if (name === "Button") {
    const hasVariant = node.attributes.some((entry) => entry.name?.name === "variant");
    return SCREEN_SIZE.test(size ?? "") && (!hasVariant || variant === "default");
  }

  const options = VARIANTS.exec(classSource(context, node))?.groups.options ?? "";
  return /size:\s*["'](?:lg|xl)["']/u.test(options) && !options.includes("variant");
}

/** Lays a bar's buttons out without being the bar, so what's around it decides. */
const ACTION_ROWS = new Set(["BottomBarActions", "TaskActions"]);

/** False where nothing around it is drawn here: a helper whose caller places it. */
function sitsInPage(node) {
  let isPlacedHere = false;

  for (let parent = node.parent.parent; parent; parent = parent.parent) {
    // A prop hands it to a piece, which places it.
    if (parent.type === "JSXAttribute") {
      return false;
    }

    if (parent.type === "JSXElement" && !ACTION_ROWS.has(elementName(parent.openingElement))) {
      const opening = parent.openingElement;

      if (HOLDS_ITS_ACTION.test(elementName(opening))) {
        return false;
      }

      // A form or a wrapper that draws no box leaves the placing to what's around it.
      isPlacedHere ||= literalProp(opening, "className") !== "contents";
    }
  }

  return isPlacedHere;
}

export default defineRule({
  createOnce(context) {
    return {
      JSXOpeningElement(node) {
        if (isMainAction(context, node) && sitsInPage(node)) {
          context.report({ messageId: "inPage", node });
        }
      },
    };
  },

  meta: {
    docs: { description: "A screen's main action is pinned in its bottom bar." },
    messages: {
      inPage:
        "A screen's main action is pinned at the bottom, in `BottomBar` or the bar of its frame, with the other action quiet over it on a phone (zoonk-design's craft.md, R2). One that belongs to a part of the page (a form inside it, a picture's own button) is outlined, or says why it's filled in an `oxlint-disable-next-line`.",
    },
    schema: [],
    type: "problem",
  },
});
