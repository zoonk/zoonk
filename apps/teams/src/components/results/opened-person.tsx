"use client";

import { useEffect, useRef } from "react";
import { openPersonAction } from "./lead-actions";

/** Tells History somebody's page came on screen. The page itself is fetched before anybody taps. */
export function OpenedPerson({ company, personId }: { company: string; personId: string }) {
  const told = useRef(false);

  useEffect(() => {
    if (!told.current) {
      told.current = true;
      void openPersonAction({ company, input: { personId } });
    }
  }, [company, personId]);

  return null;
}
