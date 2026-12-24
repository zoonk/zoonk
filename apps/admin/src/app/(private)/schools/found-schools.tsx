"use client";

import { type SchoolToOpen } from "@zoonk/core/schools/staff/open-customer";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { safeAsync } from "@zoonk/utils/error";
import { SEARCH_QUERY_THROTTLE_MS } from "@zoonk/utils/search";
import { useEffect, useId, useState } from "react";
import { findSchoolsAction } from "./_actions/find-schools";

const SHORTEST_SEARCH = 3;

function describeSchool({ isHere, isPublic, town }: SchoolToOpen): string {
  const kind = isPublic ? "Public" : "Private";

  return [town, isPublic !== null && kind, isHere && "Already here"].filter(Boolean).join(" · ");
}

/** What's found for what was typed last. An older answer that arrives late is dropped. */
export function useFoundSchools(typed: string): { failed: boolean; found: SchoolToOpen[] | null } {
  const [answer, setAnswer] = useState<{ found: SchoolToOpen[] | null; typed: string } | null>(
    null,
  );

  const isLong = typed.trim().length >= SHORTEST_SEARCH;

  useEffect(() => {
    if (!isLong) {
      return;
    }

    const waiting = { isOver: false };

    const timer = setTimeout(async () => {
      const { data } = await safeAsync(() => findSchoolsAction(typed));

      if (!waiting.isOver) {
        setAnswer({ found: data ?? null, typed });
      }
    }, SEARCH_QUERY_THROTTLE_MS);

    return () => {
      waiting.isOver = true;
      clearTimeout(timer);
    };
  }, [isLong, typed]);

  return {
    failed: isLong && answer?.typed === typed && answer.found === null,
    found: isLong ? (answer?.found ?? null) : null,
  };
}

export function FoundSchools({
  found,
  onToggle,
  picked,
}: {
  found: readonly SchoolToOpen[];
  onToggle: (schools: readonly SchoolToOpen[], isOn: boolean) => void;
  picked: readonly SchoolToOpen[];
}) {
  const allId = useId();
  const isPicked = ({ id }: SchoolToOpen) => picked.some((one) => one.id === id);
  const all = found.every((school) => isPicked(school));

  return (
    <div className="flex flex-col rounded-lg border">
      <label
        className="text-muted-foreground flex min-h-10 cursor-pointer items-center gap-3 border-b px-3 text-sm"
        htmlFor={allId}
      >
        <Checkbox
          checked={all}
          id={allId}
          onCheckedChange={(checked) => onToggle(found, checked)}
        />
        All {found.length}
      </label>
      <ul className="max-h-64 overflow-y-auto py-1">
        {found.map((school) => (
          <li key={school.id}>
            <label
              className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1 text-sm"
              htmlFor={school.id}
            >
              <Checkbox
                id={school.id}
                checked={isPicked(school)}
                onCheckedChange={(checked) => onToggle([school], checked)}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">{school.name}</span>
                <span className="text-muted-foreground truncate text-xs">
                  {describeSchool(school)}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
