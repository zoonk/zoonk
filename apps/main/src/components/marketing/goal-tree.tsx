"use client";

import { fillGoalForm, findGoalField } from "@/components/public/goal-form";
import { getGoalStartHref } from "@/lib/public/public-hrefs";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { useEffect, useState } from "react";
import { TreeLines } from "./tree-lines";

/** `kind` names what sort of goal it is, over its words; a page about one kind leaves it out. */
export type TreeExample = { id: string; kind?: string; words: string };

function findActive({
  empty,
  examples,
  words,
}: {
  empty: number | null;
  examples: readonly TreeExample[];
  words: string;
}): number | null {
  if (!words) {
    return empty;
  }

  const index = examples.findIndex((example) => example.words === words);
  return index === -1 ? null : index;
}

/**
 * The hairlines that run from the goal box to the examples it can take, one per kind of goal. The
 * node whose words are in the box is cobalt, and the route from the box to it is stronger ink: a
 * press on an example writes it into the box and moves both. Without scripts an example opens the
 * start screen with its words. Decoration for a screen reader, except the examples themselves.
 * Under 64rem the tree turns on its side, a rail with a node per row.
 */
export function GoalTree({
  examples,
  formId,
  label,
  note,
  noteId,
  placeholder,
}: {
  examples: readonly TreeExample[];
  formId: string;
  label: string;
  note: string;
  noteId: string;
  /** The example in the box while it's empty, whose node starts cobalt. */
  placeholder: string;
}) {
  const empty = examples.findIndex((example) => example.words === placeholder);
  const emptyActive = empty === -1 ? null : empty;
  const [active, setActive] = useState<number | null>(emptyActive);

  useEffect(() => {
    const field = findGoalField(formId);

    const follow = () =>
      setActive(findActive({ empty: emptyActive, examples, words: field?.value.trim() ?? "" }));

    field?.addEventListener("input", follow);
    return () => field?.removeEventListener("input", follow);
  }, [emptyActive, examples, formId]);

  const style: CSSPropertiesWithVariables = {
    "--tree-n": String(examples.length),
    "--tree-on": String(active ?? 0),
  };

  return (
    <div className="st-tree" data-active={active === null ? undefined : true} style={style}>
      <TreeLines active={active} count={examples.length} />

      <p className="st-note st-tree-note" id={noteId}>
        {note}
      </p>

      <div aria-label={label} className="st-tree-row" role="group">
        {examples.map((example, index) => (
          <a
            className="st-tree-t"
            data-on={active === index || undefined}
            href={getGoalStartHref(example.words)}
            key={example.id}
            // oxlint-disable-next-line zoonk/held-press-control -- A plain press fills the box in place; a modified press or a page without scripts keeps the link's own navigation to the start.
            onClick={(event) => {
              if (!event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) {
                event.preventDefault();
                fillGoalForm({ formId, words: example.words });
                setActive(index);
              }
            }}
            rel="nofollow"
          >
            {example.kind && <span className="st-tree-kind st-trim">{example.kind}</span>}
            <span className="st-tree-words st-trim">{example.words}</span>
          </a>
        ))}
      </div>
    </div>
  );
}
