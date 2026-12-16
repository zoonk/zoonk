"use client";

import { type ReactNode, useId, useRef, useState } from "react";

export type ExampleTab = { id: string; name: string };

export function ExampleTabs({
  children,
  label,
  tabs,
}: {
  children: readonly ReactNode[];
  label: string;
  tabs: readonly ExampleTab[];
}) {
  const baseId = useId();
  const [active, setActive] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const tabId = (index: number) => `${baseId}-tab-${index}`;
  const panelId = (index: number) => `${baseId}-panel-${index}`;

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
              setActive(next);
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
              onClick={() => setActive(index)}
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
