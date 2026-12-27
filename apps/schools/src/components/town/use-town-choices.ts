"use client";

import { type TownChoices } from "@zoonk/core/schools/town/find-schools";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useState } from "react";

const PAUSE_MS = 200;
const SHORTEST = 3;

type Asked = { inTown: string | null; typed: string };

/** What there is to pick from for the words typed or the town opened. The last answer stays until the next is here. */
export function useTownChoices({
  asked: { inTown, typed },
  first,
  townId,
}: {
  asked: Asked;
  first: TownChoices;
  townId: string;
}): TownChoices {
  const [found, setFound] = useState<(Asked & { choices: TownChoices }) | null>(null);
  const query = typed.trim();
  const isAsking = inTown !== null || query.length >= SHORTEST;

  useEffect(() => {
    if (!isAsking) {
      return;
    }

    const request = new AbortController();

    const timer = setTimeout(
      async () => {
        const { data } = await safeAsync(async () => {
          const params = new URLSearchParams({
            town: townId,
            typed: query,
            ...(inTown !== null && { inTown }),
          });

          const response = await fetch(`/api/town-schools?${params}`, { signal: request.signal });
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Our own route, typed by the read it answers with.
          return (await response.json()) as TownChoices | null;
        });

        if (data && !request.signal.aborted) {
          setFound({ choices: data, inTown, typed: query });
        }
      },
      inTown === null ? PAUSE_MS : 0,
    );

    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [inTown, isAsking, query, townId]);

  return isAsking ? (found?.choices ?? first) : first;
}
