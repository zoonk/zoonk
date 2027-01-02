"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useState } from "react";
import { z } from "zod";

const PAUSE_MS = 150;
const SHORTEST = 3;

const foundSchema = z.object({
  schools: z.array(
    z.object({ id: z.string(), name: z.string(), place: z.string(), town: z.string().nullable() }),
  ),
});

export type FoundSchool = z.infer<typeof foundSchema>["schools"][number];

/** What the country's lists have for the words typed so far. The last answer stays until the next one is here. */
export function useOfficialSchools({
  country,
  found,
  foundFor,
  typed,
}: {
  country: string;
  /** What they had for `foundFor`, so the page draws it at once. Null once it's about another country. */
  found: FoundSchool[] | null;
  foundFor: string;
  typed: string;
}): FoundSchool[] {
  const [schools, setSchools] = useState<FoundSchool[]>(found ?? []);
  const query = typed.trim();
  const isFirst = found !== null && query === foundFor.trim();

  useEffect(() => {
    if (isFirst || query.length < SHORTEST) {
      return;
    }

    const request = new AbortController();

    const timer = setTimeout(async () => {
      const { data } = await safeAsync(async () => {
        const asked = new URLSearchParams([
          ["country", country],
          ["q", query],
        ]);

        const response = await fetch(`/api/official-schools?${asked.toString()}`, {
          signal: request.signal,
        });

        return foundSchema.parse(await response.json());
      });

      if (data && !request.signal.aborted) {
        setSchools(data.schools);
      }
    }, PAUSE_MS);

    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [country, isFirst, query]);

  if (isFirst) {
    return found;
  }

  return query.length < SHORTEST ? [] : schools;
}
