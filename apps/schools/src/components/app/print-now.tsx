"use client";

import { PrintArea } from "@zoonk/print/print-area";
import { useEffect, useRef } from "react";

function OpenWindow({ onDone }: { onDone: () => void }) {
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    const done = () => onDoneRef.current();
    globalThis.addEventListener("afterprint", done, { once: true });
    globalThis.print();
    return () => globalThis.removeEventListener("afterprint", done);
  }, []);

  return null;
}

/** Puts documents on paper and opens the browser's print window on them. */
export function PrintNow({ children, onDone }: { children: React.ReactNode; onDone: () => void }) {
  return (
    <>
      <PrintArea>{children}</PrintArea>
      <OpenWindow onDone={onDone} />
    </>
  );
}
