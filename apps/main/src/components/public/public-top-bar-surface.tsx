"use client";

import { type ComponentProps } from "react";
import { observeStartHeader } from "./page-start";
import { SiteTop } from "./site-top";

/** The public site's header, which tells the floating start button how much of the page it covers. */
export function PublicTopBarSurface(props: Omit<ComponentProps<typeof SiteTop>, "ref">) {
  return <SiteTop {...props} ref={observeStartHeader} />;
}
