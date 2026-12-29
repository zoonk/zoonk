"use client";

import { EnterLink } from "@zoonk/ui/components/enter-button";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { AuthBar } from "./auth-bar";

export function ReturnToZoonk({ children, href }: { children: string; href: string }) {
  return (
    <AuthBar>
      <EnterLink href={href} link={DocumentLink} size="lg">
        {children}
      </EnterLink>
    </AuthBar>
  );
}
