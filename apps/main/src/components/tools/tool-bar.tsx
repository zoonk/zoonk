"use client";

import { fillField } from "@zoonk/ui/lib/fill-field";
import { TOOL_WORDS_PARAM } from "@/lib/public/public-hrefs";
import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { type ToolBoxClassNames } from "@zoonk/learn/tools/tool-box";
import { type ReactNode, useEffect, useRef } from "react";
import "./tool-bar.css";

/** The tool box's parts in the public site's bar look: the goal box's own bar, with the tool's words. */
export const TOOL_BAR_CLASS_NAMES: ToolBoxClassNames = {
  controls: "st-bar-controls",
  form: "st-bar-form st-tool-form",
  label: "st-bar-label",
  say: "st-bar-say",
  submit: "st-bar-go",
  words: "st-bar-words",
};

/**
 * A tool's box as a bar on a public page. Words an example on another page carried here are typed in
 * for the visitor, who still sends them.
 */
function PublicToolBar({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const words = new URLSearchParams(globalThis.location.search).get(TOOL_WORDS_PARAM);
    const field = bar.current?.querySelector("textarea");

    if (words && field && !field.value) {
      fillField(field, words.slice(0, MAX_GOAL_PROMPT_LENGTH));
    }
  }, []);

  return (
    <div className="st-bar" ref={bar}>
      {children}
    </div>
  );
}

/** Wraps a tool's box as a bar on a public page, and leaves it as it is in the app. */
export function ToolBar({ bar, children }: { bar: boolean; children: ReactNode }) {
  return bar ? <PublicToolBar>{children}</PublicToolBar> : children;
}
