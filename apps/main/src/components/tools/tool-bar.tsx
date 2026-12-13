import { type ToolBoxClassNames } from "@zoonk/learn/tools/tool-box";
import { type ReactNode } from "react";

/** The tool box's parts in the public site's bar look: the goal box's own bar, with the tool's words. */
export const TOOL_BAR_CLASS_NAMES: ToolBoxClassNames = {
  controls: "st-bar-controls",
  form: "st-bar-form st-tool-form",
  label: "st-bar-label",
  say: "st-bar-say",
  submit: "st-bar-go",
  words: "st-bar-words",
};

/** Wraps a tool's box as a bar on a public page, and leaves it as it is in the app. */
export function ToolBar({ bar, children }: { bar: boolean; children: ReactNode }) {
  return bar ? <div className="st-bar">{children}</div> : children;
}
