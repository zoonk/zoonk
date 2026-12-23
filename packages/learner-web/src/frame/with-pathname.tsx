"use client";

import { Suspense } from "react";
import { usePathname } from "../i18n/navigation";

function CurrentPathname({ children }: { children: (pathname: string) => React.ReactNode }) {
  return children(usePathname());
}

/** An address with an id in it is known only once its page is open, so until then the path is null. */
export function WithPathname({
  children,
}: {
  children: (pathname: string | null) => React.ReactNode;
}) {
  return (
    <Suspense fallback={children(null)}>
      <CurrentPathname>{children}</CurrentPathname>
    </Suspense>
  );
}
