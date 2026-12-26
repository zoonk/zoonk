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

/** What the lists have for the words typed so far. The last answer stays until the next one is here. */
export function useOfficialSchools(typed: string): FoundSchool[] {
  const [schools, setSchools] = useState<FoundSchool[]>([]);
  const query = typed.trim();

  useEffect(() => {
    if (query.length < SHORTEST) {
      return;
    }

    const request = new AbortController();

    const timer = setTimeout(async () => {
      const { data } = await safeAsync(async () => {
        const response = await fetch(`/api/official-schools?q=${encodeURIComponent(query)}`, {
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
  }, [query]);

  return query.length < SHORTEST ? [] : schools;
}
