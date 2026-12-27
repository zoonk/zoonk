"use client";

import { getLibraryPath } from "@/lib/school-paths";
import { useTypedQuery } from "@/lib/use-typed-query";
import { useRef } from "react";
import { TopicBox } from "./topic-box";

const PAUSE_MS = 150;

function listFound(area: HTMLElement): HTMLElement[] {
  return [...area.querySelectorAll<HTMLElement>("[data-found] a")];
}

/**
 * The library's one box: a code or a few words, answered as somebody types. Down goes into what was found,
 * Enter opens the first one, and the words stay in the address so going back finds them.
 */
export function LibrarySearch({ children, find }: { children: React.ReactNode; find: string }) {
  const area = useRef<HTMLDivElement>(null);

  const { isPending, type, typed } = useTypedQuery({
    getPath: getLibraryPath,
    pauseMs: PAUSE_MS,
    query: find,
  });

  const move = (event: React.KeyboardEvent, by: -1 | 1) => {
    const found = area.current ? listFound(area.current) : [];
    const next = found.findIndex((link) => link.contains(document.activeElement)) + by;

    if (found.length === 0) {
      return;
    }

    event.preventDefault();

    if (next < 0) {
      area.current?.querySelector("input")?.focus();
    } else {
      found[Math.min(next, found.length - 1)]?.focus();
    }
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- The arrows only move between the box and its links, which Tab reaches too.
    <div
      className="flex flex-col gap-6"
      onKeyDown={(event) => {
        if (event.key === "ArrowDown") {
          move(event, 1);
        } else if (event.key === "ArrowUp") {
          move(event, -1);
        }
      }}
      ref={area}
    >
      <TopicBox
        className="bg-card h-14 rounded-2xl shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)] sm:h-16"
        inputClassName="text-lg sm:text-xl"
        isPending={isPending}
        onEnter={() => {
          // What's listed answers the words that are there, never the ones before them.
          if (!isPending && typed.trim() === find && area.current) {
            listFound(area.current)[0]?.click();
          }
        }}
        onType={type}
        typed={typed}
      />
      <div aria-busy={isPending} data-found="">
        {children}
      </div>
    </div>
  );
}
