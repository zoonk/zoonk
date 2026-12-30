"use client";

import { isDashboardPath } from "@/lib/dashboard-path";
import { hasSessionHint } from "@zoonk/learner-web/lib/learner/session-hint";
import { createOnDemandPalette } from "@zoonk/ui/lib/on-demand-palette";
import { usePathname } from "next/navigation";

const usePaletteDialog = createOnDemandPalette(() => import("./site-palette-dialog"));

function Palette({ companySlug, pathname }: { companySlug: string; pathname: string }) {
  const Dialog = usePaletteDialog({ shouldPreload: hasSessionHint })?.SitePaletteDialog;

  // Each page starts with the palette closed and empty.
  return Dialog ? <Dialog companySlug={companySlug} key={pathname} /> : null;
}

/** A company's site has its search on every page but its team's, for whoever asks for it. */
export function SitePalette({ companySlug }: { companySlug: string }) {
  const pathname = usePathname();

  return isDashboardPath(pathname) ? null : (
    <Palette companySlug={companySlug} pathname={pathname} />
  );
}
