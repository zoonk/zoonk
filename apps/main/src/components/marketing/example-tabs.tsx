"use client";

import { fillGoalForm } from "@/components/public/goal-form";
import { type ReactNode, useId, useRef, useState } from "react";

export type ExampleTab = {
  id: string;
  /** Words a press writes into the goal box with `formId`, as if typed. */
  fill?: string;
  name: string;
};

/**
 * Examples of what a page's box gives, as tabs over the stage: a press shows its example, and on a
 * page whose tabs are goals, writes that goal into the box. Every example stays in the page's HTML,
 * stacked in one cell, so switching never moves what follows.
 */
export function ExampleTabs({
  children,
  formId,
  label,
  tabs,
}: {
  children: readonly ReactNode[];
  formId?: string;
  label: string;
  tabs: readonly ExampleTab[];
}) {
  const baseId = useId();
  const [active, setActive] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const tabId = (index: number) => `${baseId}-tab-${index}`;
  const panelId = (index: number) => `${baseId}-panel-${index}`;

  const choose = (index: number) => {
    setActive(index);
    const words = tabs[index]?.fill;

    if (formId && words) {
      fillGoalForm({ formId, words });
    }
  };

  return (
    <>
      <div className="st-tabs-row">
        <div
          aria-label={label}
          className="st-tabs"
          onKeyDown={(event) => {
            const step = { ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1 }[event.key];

            if (step) {
              event.preventDefault();
              const next = (active + step + tabs.length) % tabs.length;
              choose(next);
              buttons.current[next]?.focus();
            }
          }}
          role="tablist"
          tabIndex={-1}
        >
          {tabs.map((tab, index) => (
            <button
              aria-controls={panelId(index)}
              aria-selected={index === active}
              id={tabId(index)}
              key={tab.id}
              onClick={() => choose(index)}
              ref={(button) => {
                buttons.current[index] = button;
              }}
              role="tab"
              tabIndex={index === active ? 0 : -1}
              type="button"
            >
              {tab.name}
            </button>
          ))}
        </div>
      </div>

      <i aria-hidden="true" className="st-drop" />

      <div className="st-panels">
        {children.map((panel, index) => (
          <div
            aria-labelledby={tabId(index)}
            data-hidden={index === active ? undefined : true}
            id={panelId(index)}
            inert={index !== active}
            key={tabs[index]?.id ?? index}
            role="tabpanel"
          >
            {panel}
          </div>
        ))}
      </div>
    </>
  );
}
