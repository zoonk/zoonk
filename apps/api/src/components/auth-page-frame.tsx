"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { AuthMain } from "./auth-main";

/** A company's claim is one of the steps on its site, whose frame it draws itself. */
const OWN_FRAME = "claim";

export function AuthPageFrame({ children }: { children: React.ReactNode }) {
  return useSelectedLayoutSegment() === OWN_FRAME ? children : <AuthMain>{children}</AuthMain>;
}
