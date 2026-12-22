"use client";

import { SiteTop } from "@zoonk/ui/components/site-top";
import { type ComponentProps } from "react";
import { observeStartHeader } from "./page-start";

/** The public site's header, which tells the floating start button how much of the page it covers. */
export function PublicTopBarSurface(props: Omit<ComponentProps<typeof SiteTop>, "ref">) {
  return <SiteTop {...props} ref={observeStartHeader} />;
}
