import { type FoundTopics } from "@zoonk/core/schools/ask/find-topics";
import { useEffect, useState } from "react";
import { lookForTopics } from "./search-requests";

const PAUSE_MS = 250;
const SHORTEST = 3;

const NONE: FoundTopics["items"] = [];

type Found = { items: FoundTopics["items"]; typed: string };

/**
 * Official topics for what's typed. They come by themselves and always last, since the library takes longer
 * to look through than a school's people.
 */
export function useTopics({
  enabled,
  schoolId,
  typed,
}: {
  enabled: boolean;
  schoolId: string;
  typed: string;
}): { isLooking: boolean; items: FoundTopics["items"] } {
  const [found, setFound] = useState<Found>({ items: NONE, typed: "" });
  const looks = enabled && typed.length >= SHORTEST;

  useEffect(() => {
    if (!looks) {
      return;
    }

    const request = { isCurrent: true };

    const timer = setTimeout(() => {
      void lookForTopics({ schoolId, typed }).then((items) => {
        if (request.isCurrent) {
          setFound({ items, typed });
        }
      });
    }, PAUSE_MS);

    return () => {
      request.isCurrent = false;
      clearTimeout(timer);
    };
  }, [looks, schoolId, typed]);

  const isFound = looks && found.typed === typed;
  return { isLooking: looks && !isFound, items: isFound ? found.items : NONE };
}
