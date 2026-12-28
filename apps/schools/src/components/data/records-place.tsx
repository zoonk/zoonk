"use client";

import { useEffect, useRef } from "react";

export const RECORDS_ID = "records";

/** The end of a student's page, brought into sight for whoever came for their records: it's read after the page opens. */
export function RecordsPlace({ children }: { children: React.ReactNode }) {
  const place = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (globalThis.location.hash === `#${RECORDS_ID}`) {
      place.current?.scrollIntoView({ block: "center" });
    }
  }, []);

  return (
    <div id={RECORDS_ID} ref={place}>
      {children}
    </div>
  );
}
