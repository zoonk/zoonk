"use client";

import { SiteBarSubmit } from "@zoonk/ui/components/site-bar";
import { type ReactNode, useRef } from "react";
import { useFormSent } from "./use-form-sent";

/** The box's button, busy from the press until the next page is there: a sentence can take a second to read. */
export function BoxSubmit({ children }: { children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null);
  const isSent = useFormSent(button);

  return (
    <SiteBarSubmit busy={isSent} ref={button}>
      {children}
    </SiteBarSubmit>
  );
}
