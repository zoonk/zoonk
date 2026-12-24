"use client";

import { useFormSent } from "@/components/use-form-sent";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRef } from "react";

/** The box's button at a step's size, busy until the next page is there. */
export function BoxSubmitWide({ children, form }: { children: React.ReactNode; form: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const isSent = useFormSent(button);

  return (
    <EnterButton busy={isSent} form={form} ref={button} type="submit">
      {children}
    </EnterButton>
  );
}
