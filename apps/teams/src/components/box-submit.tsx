"use client";

import { SiteBarSubmit } from "@zoonk/ui/components/site-bar";
import { type ReactNode, useRef } from "react";
import { useFormSent } from "./use-form-sent";

export function BoxSubmit({ children }: { children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null);
  const isSent = useFormSent(button);

  return (
    <SiteBarSubmit busy={isSent} ref={button}>
      {children}
    </SiteBarSubmit>
  );
}
